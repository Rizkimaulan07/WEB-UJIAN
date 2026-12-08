let audioContext: AudioContext | null = null
let alarmTimer: number | null = null
let alarmActive = false
let sirenOscillators: OscillatorNode[] = []
let sirenToneGains: GainNode[] = []
let sirenMasterGain: GainNode | null = null
let sirenFilter: BiquadFilterNode | null = null
let sirenCompressor: DynamicsCompressorNode | null = null

function getContext() {
  if (typeof window === 'undefined') return null
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext

  if (!AudioContextClass) return null
  audioContext ??= new AudioContextClass()
  return audioContext
}

/**
 * Dipanggil dari gestur pengguna (tombol Mulai). Browser hanya mengizinkan
 * audio setelah ada interaksi, jadi konteks audio "dibangunkan" di sini.
 */
export async function primeAlarm() {
  const context = getContext()
  if (!context) return

  try {
    if (context.state === 'suspended') await context.resume()

    const buffer = context.createBuffer(1, 1, 22050)
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.start(0)
    source.onended = () => source.disconnect()
  } catch {
    // Perangkat dapat memblokir audio; ujian tetap bisa berjalan.
  }
}

function createSiren(context: AudioContext) {
  const master = context.createGain()
  master.gain.value = 0.0001

  // Compressor menjaga puncak tetap terkendali agar sirine terdengar
  // keras tanpa distorsi digital yang menyakitkan.
  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -2
  compressor.knee.value = 4
  compressor.ratio.value = 4
  compressor.attack.value = 0.003
  compressor.release.value = 0.25

  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 3200
  filter.Q.value = 0.8

  const tones = [0, 9].map((detune) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()

    oscillator.type = 'square'
    oscillator.frequency.value = 760
    oscillator.detune.value = detune
    gain.gain.value = 0.3

    oscillator.connect(gain)
    gain.connect(filter)
    oscillator.start()

    return { oscillator, gain }
  })

  filter.connect(master)
  master.connect(compressor)
  compressor.connect(context.destination)

  const now = context.currentTime
  master.gain.setValueAtTime(0.0001, now)
  master.gain.exponentialRampToValueAtTime(1, now + 0.05)

  return {
    master,
    filter,
    compressor,
    oscillators: tones.map((tone) => tone.oscillator),
    toneGains: tones.map((tone) => tone.gain),
  }
}

export async function playAlarm() {
  const context = getContext()
  if (!context) return

  try {
    if (context.state === 'suspended') await context.resume()
  } catch {
    return
  }

  if (alarmActive) return
  alarmActive = true

  const siren = createSiren(context)
  sirenMasterGain = siren.master
  sirenFilter = siren.filter
  sirenCompressor = siren.compressor
  sirenOscillators = siren.oscillators
  sirenToneGains = siren.toneGains

  let high = false
  const sweep = () => {
    if (!audioContext || !alarmActive) return

    high = !high
    const now = audioContext.currentTime
    const target = high ? 1180 : 760

    for (const oscillator of sirenOscillators) {
      oscillator.frequency.cancelScheduledValues(now)
      oscillator.frequency.setValueAtTime(oscillator.frequency.value, now)
      oscillator.frequency.exponentialRampToValueAtTime(target, now + 0.22)
    }
  }

  sweep()
  alarmTimer = window.setInterval(sweep, 470)
}

export async function testAlarm(durationMs = 900) {
  const context = getContext()
  if (!context) return false

  try {
    await primeAlarm()
    await playAlarm()
    window.setTimeout(() => stopAlarm(), Math.max(300, durationMs))
    return true
  } catch {
    return false
  }
}

export function stopAlarm() {
  alarmActive = false

  if (alarmTimer !== null) {
    window.clearInterval(alarmTimer)
    alarmTimer = null
  }

  const context = audioContext
  const master = sirenMasterGain
  const filter = sirenFilter
  const compressor = sirenCompressor
  const oscillators = sirenOscillators
  const toneGains = sirenToneGains

  sirenMasterGain = null
  sirenFilter = null
  sirenCompressor = null
  sirenOscillators = []
  sirenToneGains = []

  if (context && master) {
    const now = context.currentTime
    try {
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(master.gain.value, now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.08)
    } catch {
      // Gain mungkin sudah dihentikan.
    }
  }

  const stopAt = context ? context.currentTime + 0.12 : 0
  for (const oscillator of oscillators) {
    try {
      oscillator.stop(stopAt)
    } catch {
      // Osilator mungkin sudah berhenti.
    }
    oscillator.onended = () => {
      try {
        oscillator.disconnect()
      } catch {
        // Sudah terputus.
      }
    }
  }

  if (oscillators.length > 0) {
    window.setTimeout(() => {
      for (const gain of toneGains) {
        try {
          gain.disconnect()
        } catch {
          // Sudah terputus.
        }
      }
      try {
        filter?.disconnect()
        master?.disconnect()
        compressor?.disconnect()
      } catch {
        // Node mungkin sudah dibersihkan.
      }
    }, 220)
  }
}
