import { loadGainClamp } from './setup'
import { createAudioContext } from '../utils/audioContext'
import { connectDryWet, setupDemoUI, showLoadError } from '../utils/setupDemoUI'

const audio = new Audio('vibes.mp3')
const audioContext = createAudioContext(48000)

// At load: the module, the context and the configs. The chain waits for the first Play.
const demo = await loadGainClamp().catch(showLoadError)

const gainSlider = document.getElementById('gain-slider')! as HTMLInputElement
const gainValue = document.getElementById('gain-value')!

const { removeLoadingIndicator } = setupDemoUI({
  audio,
  audioContext,
  // The first Play, on the running context: the chain and the graph.
  start: async () => {
    const chain = await demo.start(audioContext)
    chain.gain.value = parseFloat(gainSlider.value)

    // The slider drives the gain's AudioParam, raw; the processor clamps what reaches the model to
    // at most 1.0 in its pre_process, on the audio thread.
    gainSlider.oninput = () => {
      const val = parseFloat(gainSlider.value)
      gainValue.textContent = val.toFixed(2)
      chain.gain.setTargetAtTime(val, audioContext.currentTime, 0.01)
    }

    const sourceNode = audioContext.createMediaElementSource(audio)
    const dry = connectDryWet(audioContext, sourceNode, chain.audioNode.node)
    return {
      getLatency: chain.getLatency,
      remeasure: chain.remeasure,
      dry,
      plan: chain.plan,
      waitsForConsent: chain.waitsForConsent,
      tryNonetheless: chain.tryNonetheless,
    }
  },
})

gainSlider.oninput = () =>
  (gainValue.textContent = parseFloat(gainSlider.value).toFixed(2))

removeLoadingIndicator()
console.log('Demo initialized and ready!')
