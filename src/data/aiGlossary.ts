// Words to know for the AI learning pages (Neuron Lab, How AI learns, and the
// two deep-dive blog posts). Tap a dotted word on those pages to see its line.
// Plain data, no React; tests/site/learn.test.ts checks every <Term k="..."> in
// the pages has an entry here.

export interface GlossaryEntry {
  word: string;
  meaning: string;
}

export const AI_GLOSSARY: Record<string, GlossaryEntry> = {
  neuron: { word: 'Neuron', meaning: 'A tiny decision-maker: it multiplies each input by a weight, adds them up with a bias, and answers yes or no (or a number in between).' },
  input: { word: 'Input', meaning: 'A clue going into a neuron, usually a number such as 0 or 1, or a pixel’s brightness.' },
  weight: { word: 'Weight', meaning: 'How much a neuron trusts one input. Big means it matters a lot; negative means it pushes towards “no”. Learning means changing the weights.' },
  bias: { word: 'Bias', meaning: 'One extra number added to the total. It sets how easily the neuron says yes, like a volume knob.' },
  perceptron: { word: 'Perceptron', meaning: 'Frank Rosenblatt’s 1950s neuron that learns: when it answers wrong, it nudges its weights towards the right answer.' },
  activation: { word: 'Activation', meaning: 'The rule that turns a neuron’s total into its answer, such as “yes if above zero”.' },
  step: { word: 'Step function', meaning: 'An on/off rule: 0 below the line, 1 above it. Simple, but its slope is zero, so it can’t tell hidden neurons how to improve.' },
  sigmoid: { word: 'Sigmoid', meaning: 'A soft S-shaped switch that slides smoothly from 0 to 1. Its slope is never zero, which lets backpropagation work.' },
  relu: { word: 'ReLU', meaning: 'A popular modern rule: below zero, answer 0; above zero, pass the total straight through.' },
  'learning-rate': { word: 'Learning rate', meaning: 'How big each nudge is. Too big and the network jumps around; too small and it learns slowly.' },
  round: { word: 'Round (epoch)', meaning: 'One pass through all the training examples.' },
  loss: { word: 'Loss', meaning: 'A score for how wrong the answers are. Training tries to make it smaller.' },
  slope: { word: 'Slope (gradient)', meaning: 'How much the loss changes when you turn one weight a little. It shows which way to turn.' },
  'gradient-descent': { word: 'Gradient descent', meaning: 'Learning by small steps downhill: turn every weight a little in the direction that lowers the loss, then repeat.' },
  backprop: { word: 'Backpropagation', meaning: 'Sending the error backwards through the layers so every weight learns its share of the blame. Popularised in 1986.' },
  'hidden-layer': { word: 'Hidden layer', meaning: 'Neurons between the input and the output. They find patterns that no single neuron could.' },
  parameter: { word: 'Parameter', meaning: 'Any number the network learns: its weights and biases. Model sizes like “8 billion” count these.' },
  overfitting: { word: 'Overfitting', meaning: 'Memorising the training examples instead of learning the general pattern, so new examples go wrong.' },
  mnist: { word: 'MNIST', meaning: 'A famous collection of 70,000 small pictures of handwritten digits (60,000 to learn from, 10,000 to test).' },
  gpu: { word: 'GPU (graphics card)', meaning: 'A chip built to do thousands of small sums at once. Training a network is exactly that kind of work.' },
  xor: { word: 'XOR', meaning: '“Yes if exactly one input is on, but not both.” One neuron can’t learn it; two layers can.' },
  token: { word: 'Token', meaning: 'A small piece of text, a whole word or part of one. Chatbots read and write tokens one at a time.' },
  embedding: { word: 'Embedding', meaning: 'A list of numbers that stands for a token. Words with similar meanings get similar lists.' },
  attention: { word: 'Attention', meaning: 'Each word looks at the other words and decides how much each one matters to its meaning.' },
  qkv: { word: 'Query, key, value', meaning: 'Three lists of numbers each word makes: what it is looking for, what it offers, and what it hands over if picked.' },
  softmax: { word: 'Softmax', meaning: 'Turns a row of scores into percentages that add up to 100%, giving the biggest score the biggest share.' },
  transformer: { word: 'Transformer', meaning: 'The 2017 network design built on attention. Almost every modern chatbot uses it.' },
  encoder: { word: 'Encoder', meaning: 'The half of a Transformer that reads the whole input at once to understand it.' },
  decoder: { word: 'Decoder', meaning: 'The half of a Transformer that writes the output one token at a time.' },
  mask: { word: 'Mask', meaning: 'A rule that stops a word from looking at words that come after it, so the model can’t peek ahead while writing.' },
  llm: { word: 'Large language model (LLM)', meaning: 'A very big Transformer trained on huge amounts of text to predict the next token, like ChatGPT or Claude.' },
};

export type GlossaryKey = keyof typeof AI_GLOSSARY;
