import {
  NOISE_LENGTH,
  RUB_LOW_FREQUENCY,
  RUB_Q,
  RUB_SMOOTHING,
  TURN_ATTACK,
  TURN_DECAY,
  TURN_FREQUENCY,
  TURN_HOLD,
  TURN_VOLUME,
} from '../config'
import { fillNoise, rubFrequencyAt, rubVolumeAt } from '../logic/sound'

interface Nodes {
  context: AudioContext
  rubGain: AudioParam
  rubFrequency: AudioParam
  turnGain: AudioParam
}

export class PaperSound {
  private readonly createContext: () => AudioContext
  private readonly random: () => number
  private nodes: Nodes | null = null
  private lastSpeed = 0

  constructor(createContext: () => AudioContext, random: () => number) {
    this.createContext = createContext
    this.random = random
  }

  unlock(): void {
    this.nodes ??= this.createNodes()
    if (!this.nodes || this.nodes.context.state === 'running') return
    // 操作と認められずに失敗しても、次の操作でまた試す
    this.nodes.context.resume().catch(() => {})
  }

  update(speed: number, turned: boolean): void {
    // 止まっている間の変更はたまり、再開したときにまとめて鳴ってしまう
    if (this.nodes?.context.state !== 'running') return
    const { context, rubGain, rubFrequency, turnGain } = this.nodes
    const now = context.currentTime
    if (speed !== this.lastSpeed) {
      this.lastSpeed = speed
      rubGain.setTargetAtTime(rubVolumeAt(speed), now, RUB_SMOOTHING)
      rubFrequency.setTargetAtTime(rubFrequencyAt(speed), now, RUB_SMOOTHING)
    }
    if (turned) {
      turnGain.setTargetAtTime(TURN_VOLUME, now, TURN_ATTACK)
      turnGain.setTargetAtTime(0, now + TURN_HOLD, TURN_DECAY)
    }
  }

  suspend(): void {
    if (!this.nodes) return
    this.silence(this.nodes)
    this.nodes.context.suspend().catch(() => {})
  }

  private createNodes(): Nodes | null {
    try {
      const context = this.createContext()
      const nodes = { context, ...connectRub(context, this.random), turnGain: connectTurn(context) }
      context.addEventListener('statechange', () => {
        if (context.state !== 'running') this.silence(nodes)
      })
      return nodes
    } catch {
      // 音が使えない環境でも、紙は引き出せるようにする
      return null
    }
  }

  private silence({ context, rubGain, turnGain }: Nodes): void {
    for (const gain of [rubGain, turnGain]) {
      gain.cancelScheduledValues(context.currentTime)
      gain.setValueAtTime(0, context.currentTime)
    }
    // 残しておくと、再開後の速さが中断前と同じときに、音量が 0 のままになる
    this.lastSpeed = 0
  }
}

function connectRub(context: AudioContext, random: () => number): Pick<Nodes, 'rubGain' | 'rubFrequency'> {
  const buffer = context.createBuffer(1, NOISE_LENGTH * context.sampleRate, context.sampleRate)
  fillNoise(buffer.getChannelData(0), random)
  const noise = context.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = RUB_Q
  filter.frequency.value = RUB_LOW_FREQUENCY
  const gain = connectSilentGain(context, noise.connect(filter))
  noise.start()
  return { rubGain: gain, rubFrequency: filter.frequency }
}

function connectTurn(context: AudioContext): AudioParam {
  const oscillator = context.createOscillator()
  oscillator.type = 'triangle'
  oscillator.frequency.value = TURN_FREQUENCY
  const gain = connectSilentGain(context, oscillator)
  oscillator.start()
  return gain
}

function connectSilentGain(context: AudioContext, source: AudioNode): AudioParam {
  const node = context.createGain()
  node.gain.value = 0
  source.connect(node).connect(context.destination)
  return node.gain
}
