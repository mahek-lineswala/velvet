// NowPlaying helper
// Reads Windows' System Media Transport Controls (the media overlay you see when
// you press a volume key) and prints one JSON line to stdout every 250 ms.
// Electron starts this process and reads those lines.

using System.Text.Json;
using Windows.Media.Control;
using Windows.Storage.Streams;

using SessionManager = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;
using PlaybackStatus = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus;

var jsonOptions = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
var manager = await SessionManager.RequestAsync();

// Album art is only read for a few seconds after a track change (it's the expensive part).
// Spotify often updates the title first and the thumbnail a moment later, hence the window.
string lastTrackKey = "";
string? lastArt = null;
DateTime artCheckUntil = DateTime.MinValue;

while (true)
{
    try
    {
        var session = PickSession(manager);
        if (session == null)
        {
            Emit(new { active = false });
        }
        else
        {
            var props = await session.TryGetMediaPropertiesAsync();
            var timeline = session.GetTimelineProperties();
            var playback = session.GetPlaybackInfo();

            var trackKey = $"{props.Title}|{props.Artist}";
            var trackChanged = trackKey != lastTrackKey;
            if (trackChanged)
            {
                lastTrackKey = trackKey;
                artCheckUntil = DateTime.UtcNow.AddSeconds(3);
            }

            var artChanged = false;
            if (DateTime.UtcNow < artCheckUntil)
            {
                var art = await ReadThumbnail(props.Thumbnail);
                if (art != null && art != lastArt)
                {
                    lastArt = art;
                    artChanged = true;
                }
            }

            Emit(new
            {
                active = true,
                app = session.SourceAppUserModelId,
                title = props.Title,
                artist = props.Artist,
                album = props.AlbumTitle,
                positionSec = timeline.Position.TotalSeconds,
                durationSec = (timeline.EndTime - timeline.StartTime).TotalSeconds,
                // When Windows last updated the position. The app adds the time
                // passed since then, because Spotify only updates on play/pause/seek.
                updatedAtMs = timeline.LastUpdatedTime.ToUnixTimeMilliseconds(),
                playing = playback.PlaybackStatus == PlaybackStatus.Playing,
                trackChanged,
                // Album art is large, so it's only sent on the line where it changes.
                artDataUrl = artChanged ? lastArt : null
            });
        }
    }
    catch (Exception ex)
    {
        Emit(new { active = false, error = ex.Message });
    }

    await Task.Delay(250);
}

// Prefer Spotify, then whatever is currently playing, then Windows' "current" session.
static GlobalSystemMediaTransportControlsSession? PickSession(SessionManager m)
{
    var sessions = m.GetSessions();
    return sessions.FirstOrDefault(s => s.SourceAppUserModelId.Contains("Spotify", StringComparison.OrdinalIgnoreCase)
                                        && s.GetPlaybackInfo().PlaybackStatus == PlaybackStatus.Playing)
        ?? sessions.FirstOrDefault(s => s.GetPlaybackInfo().PlaybackStatus == PlaybackStatus.Playing)
        ?? m.GetCurrentSession();
}

// Turns the album-art thumbnail stream into a base64 data URL the renderer can use directly.
static async Task<string?> ReadThumbnail(IRandomAccessStreamReference? thumb)
{
    if (thumb == null) return null;
    try
    {
        using var stream = await thumb.OpenReadAsync();
        using var reader = new DataReader(stream.GetInputStreamAt(0));
        await reader.LoadAsync((uint)stream.Size);
        var bytes = new byte[stream.Size];
        reader.ReadBytes(bytes);
        var type = string.IsNullOrEmpty(stream.ContentType) ? "image/png" : stream.ContentType;
        return $"data:{type};base64,{Convert.ToBase64String(bytes)}";
    }
    catch { return null; }
}

void Emit(object payload)
{
    Console.WriteLine(JsonSerializer.Serialize(payload, jsonOptions));
    Console.Out.Flush();
}
