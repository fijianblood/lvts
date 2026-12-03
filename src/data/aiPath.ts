// The AI learning path: four pages from easiest to deepest, each ending with a
// "Next step" card. Plain data; tests/site/learn.test.ts checks every page id exists.

export interface PathStep {
  /** Page id from src/data/routes.ts. */
  page: string;
  /** Short name in the path bar. */
  short: string;
  title: string;
  /** One line on what you get there. */
  blurb: string;
}

export const AI_PATH: PathStep[] = [
  { page: 'neuron-lab', short: 'Play', title: 'Neuron Lab', blurb: 'Move one neuron’s dials by hand, then watch it learn by itself.' },
  { page: 'neuron-learn', short: 'Story', title: 'How AI learns', blurb: 'From the first artificial neuron in 1943 to chatbots, in plain words.' },
  { page: 'post-perceptron-to-backprop', short: 'Deep dive 1', title: 'Perceptron to backprop', blurb: 'How the dials learn, with real numbers, pictures and a digit reader you can train.' },
  { page: 'post-how-transformers-work', short: 'Deep dive 2', title: 'How transformers work', blurb: 'Attention, the idea inside ChatGPT and Claude, explained simply.' },
];
