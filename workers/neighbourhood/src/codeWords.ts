// The words secret codes are made of (accounts.ts): short, friendly and easy for children to copy down.
// 256 of them, so each word is worth exactly 8 bits. Don't change or reorder them: nothing breaks, but keep the count at 256.
export const WORDS: readonly string[] = `
acorn amber anchor apple arrow autumn bacon badge bagel bamboo banana banjo barrel basket beach bean
bell berry bicycle bird biscuit blanket blossom blue boat bongo book boot bottle bowl branch bread
breeze brick bridge bronze broom bubble bucket bus butter button cabin cactus cake camel camera candle
canoe captain car carpet carrot castle cedar chalk cherry chess circle circus clay clock cloud clover
coconut comet compass cookie copper coral corn cotton cousin crab crayon cricket crown cup curry daisy
dance desk diamond dinner dolphin donkey door dragon drum duck eagle echo eel elbow engine falcon
farm feather fern ferry fiddle fig finger fire fish flag flute forest fork fountain frog garden
garlic gate gecko ginger giraffe glove goat gold grape grass green guava guitar hammer harbour hat
helmet heron hill honey horse house igloo island ivory jacket jam jelly jigsaw jungle kayak kettle
key king kite kitten ladder lagoon lamp lantern leaf lemon letter lily lion lizard lobster lolly
lotus magnet mango maple marble market mask meadow melon mirror mitten monkey moon mountain muffin music
napkin needle nest noodle nutmeg oak ocean olive onion orange orchid otter owl paddle paint panda
papaya paper parrot peach peanut pearl pencil penguin pepper piano picnic pillow pilot pineapple planet pocket
pony potato pumpkin puzzle quilt rabbit radio rain rainbow reef ribbon rice river robot rocket rose
rugby sail salt sand scarf school shell ship silver sky snail soccer spoon star starfish sugar
summer sun sunset swing table taro teapot tiger toast tomato train tree trumpet tulip turtle umbrella
`.trim().split(/\s+/).slice(0, 256);
