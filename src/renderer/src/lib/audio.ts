// Captures what the PC is playing (WASAPI loopback, via Electron's display-media
// handler in main/index.ts) and feeds it into a Web Audio AnalyserNode.
// The audio is only analysed, never played back, so there's no echo.

export interface LoopbackHandle {
  analyser: AnalyserNode
  stop(): void
}

export async function startLoopback(): Promise<LoopbackHandle> {
  // Chromium requires a video track in this call; it's stopped straight away.
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
  stream.getVideoTracks().forEach((t) => t.stop())

  const audioTracks = stream.getAudioTracks()
  if (!audioTracks.length) throw new Error('No loopback audio track')

  const ctx = new AudioContext()
  const source = ctx.createMediaStreamSource(new MediaStream(audioTracks))
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  analyser.smoothingTimeConstant = 0.55
  source.connect(analyser) // deliberately NOT connected to ctx.destination

  return {
    analyser,
    stop: () => {
      audioTracks.forEach((t) => t.stop())
      void ctx.close()
    }
  }
}
