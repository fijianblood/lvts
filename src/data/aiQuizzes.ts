// "Check yourself" questions at the end of each AI learning page.
// Plain data; tests/site/learn.test.ts checks every question has one right answer.

export interface QuizQuestion {
  q: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** Shown after answering, right or wrong. */
  why: string;
}

export const AI_QUIZZES: Record<string, QuizQuestion[]> = {
  'neuron-lab': [
    { q: 'What does a weight tell the neuron?', options: ['How much to trust one input', 'How fast to learn', 'How many inputs it has'], answer: 0, why: 'Each input has its own weight: big means “this clue matters a lot”, negative means “this clue pushes me towards no”.' },
    { q: 'When does the neuron change its numbers while learning?', options: ['After every example', 'Only when its answer is wrong', 'Only at the end'], answer: 1, why: 'Right answers change nothing. A wrong answer nudges the weights and bias a little towards the right one.' },
    { q: 'Why can’t one neuron learn XOR?', options: ['It needs more rounds', 'Its learning rate is too small', 'One neuron can only draw one straight line, and XOR needs two'], answer: 2, why: 'The two “yes” corners of XOR sit opposite each other, so no single straight line separates them. Two layers of neurons can.' },
  ],
  'neuron-learn': [
    { q: 'In what year was the first artificial neuron written down as maths?', options: ['1943', '1969', '2017'], answer: 0, why: 'Warren McCulloch and Walter Pitts described it in 1943. It couldn’t learn yet.' },
    { q: 'What does the bias do?', options: ['It picks which input to ignore', 'It sets how easily the neuron says yes', 'It counts the rounds'], answer: 1, why: 'The bias is added to every total, so a positive bias makes “yes” easier and a negative one makes it harder.' },
    { q: 'What made modern AI take off around 2012?', options: ['A new programming language', 'Lots of data, fast graphics cards and better designs, together', 'Faster internet in homes'], answer: 1, why: 'The core ideas were old. Huge datasets, GPUs and better network designs finally came together.' },
    { q: 'How does a chatbot write its reply?', options: ['It copies a stored answer', 'It predicts one token at a time', 'It searches the web for every word'], answer: 1, why: 'A large language model picks the next token again and again, each one based on everything before it.' },
  ],
  'post-perceptron-to-backprop': [
    { q: 'On the line graph, what does the bias dial do?', options: ['Tilts the line', 'Slides the line without tilting it', 'Removes the line'], answer: 1, why: 'The two weights set the tilt. The bias moves the line up or down, which is why AND becomes OR when only the bias changes.' },
    { q: 'Why couldn’t on/off neurons in hidden layers learn before 1986?', options: ['Computers were too slow', 'The on/off switch has zero slope, so the hidden neurons get no signal about which way to turn', 'There was no data'], answer: 1, why: 'Learning needs a slope. The smooth sigmoid has one everywhere, so backpropagation can share out the blame.' },
    { q: 'In backpropagation, which weights do NOT change in the worked example?', options: ['The ones from Input 2, because Input 2 is 0', 'The output weights', 'All of them change'], answer: 0, why: 'A weight changes by “blame × signal”. Input 2 sends a signal of 0, so its weights stay put.' },
    { q: 'How many weights and biases does the small digit-reading network have?', options: ['784', '13,002', '8 billion'], answer: 1, why: '784×16 + 16×16 + 16×10 weights, plus 16 + 16 + 10 biases, makes 13,002.' },
  ],
  'post-how-transformers-work': [
    { q: 'What is attention?', options: ['Each word deciding how much every other word matters to it', 'Reading a sentence one word at a time', 'A faster graphics card'], answer: 0, why: 'Every word compares its query with every other word’s key, and the best matches get the most say.' },
    { q: 'What does the mask do in GPT- and Claude-style models?', options: ['Hides rude words', 'Stops a word from looking at words that come after it', 'Makes the model smaller'], answer: 1, why: 'While writing one token at a time, the model must not peek at words it hasn’t written yet.' },
    { q: 'Why do very long chats cost more to run?', options: ['Attention compares every word with every word, so the work grows with the square of the length', 'Long chats use bigger words', 'The model reads them twice'], answer: 0, why: 'Double the length and attention has about four times as many pairs to compare.' },
    { q: 'How does a Transformer learn its weights?', options: ['A new rule invented in 2017', 'The same backpropagation and nudging as the 1986 networks', 'People set them by hand'], answer: 1, why: 'Attention is the new design, but the learning is still backprop turning millions of dials a little at a time.' },
  ],
};
