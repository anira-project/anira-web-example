import { loadJsCopying } from './setup'
import { createAudioContext } from '../utils/audioContext'
import { connectDryWet, setupDemoUI, showLoadError } from '../utils/setupDemoUI'

const audio = new Audio('vibes.mp3')
const audioContext = createAudioContext(48000)

// At load: the module, the context (its Workers import the worker module) and the configs.
// The chain waits for the first Play.
const demo = await loadJsCopying().catch(showLoadError)

const { removeLoadingIndicator } = setupDemoUI({
  audio,
  audioContext,
  // The first Play, on the running context: the chain and the graph.
  start: async () => {
    const chain = await demo.start(audioContext)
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

removeLoadingIndicator()
console.log('Demo initialized and ready!')
