// The Noqublox brick builder: turns what a player typed ("a bure with a coconut
// tree"), or a photo of a house or shop they sent, into a list of bricks for a
// build plot. The photo is only read, never kept here. Claude answers with data only
// (bricks with a place and a colour), never code, so nothing an AI wrote ever
// runs in a child's browser. Only the Neighbourhood server can call this (a
// service binding: it has no web address of its own); that server checks what
// was typed, limits builds per visitor and keeps every build for LvTS to approve.

import Anthropic from '@anthropic-ai/sdk';
import { WorkerEntrypoint } from 'cloudflare:workers';
import { BIG_LAYERS, BIG_SCALE, GRID, LAYERS, MAX_ADD, MAX_BRICKS, MAX_SIZE, MAX_TOTAL, PALETTE, cleanBricks, cleanPhoto, floorPlan, salvage, type AddTo, type BrickReply, type BuildPhoto } from '../../neighbourhood/src/builds.ts';

interface Env { ANTHROPIC_API_KEY: string; LOMA_MODEL?: string }

const BASICS = `You build models out of toy bricks for Noqublox, a friendly 3D game for children in Fiji made by LvTS. Players walk around as toy figures about 1.7 m tall (about 3.5 bricks).

The build plot is ${GRID} × ${GRID} studs (each stud is 0.4 m, so the plot is ${(GRID * 0.4).toFixed(0)} m square). Bricks are 0.48 m tall and stack in layers 0 to ${LAYERS - 1}; layer 0 sits on the plot.
Each brick is [x, y, z, w, d, c]:
- x, z: the brick's corner stud, 0 to ${GRID - 1} (x goes left to right as players look at the plot; z goes from the back to the front, and players come from the front, past z = ${GRID - 1})
- y: its layer, 0 to ${LAYERS - 1}
- w, d: its size in studs along x and along z, 1 to ${MAX_SIZE}
- c: its colour number:
${PALETTE.map((p, i) => `  ${i} ${p.name}`).join('\n')}

Always:
- Bricks rest on the plot or on other bricks: no floating bricks, and no two bricks in the same place.
- Real colours: brown trunks and green leaves, tan or brown thatch for a bure, blue for water, white or grey for concrete, wood browns for furniture.
- Fiji words are welcome: a bure is a traditional thatched house, a drua a double-hulled canoe, a lali a wooden drum, a tanoa a kava bowl.
- No letters, words, numbers, symbols or flags made of bricks.

Only friendly builds for children. If the request is about weapons, fighting, violence, scary or gory things, rude or adult things, alcohol, smoking or drugs, real people, brands or logos, or characters from films, TV or games, set refused to true, name to "", and bricks to [].`;

const NEW_BUILD = `${BASICS}

Make a new build of what the player asks for. Take care: this is shown to everyone, so make it detailed and good looking, something a child is proud of.
- Use the plot well: about 8 to 11 m wide, centred. Use up to ${MAX_BRICKS} bricks; bigger bricks (up to ${MAX_SIZE} × ${MAX_SIZE}) for big flat parts, small ones for details.
- Anything people live or work in (a house, bure, shop, school, church, hall) must be big enough to walk inside and furnish:
  - walls one stud thick around an empty inside at least 16 × 16 studs (room for two or three rooms with inside walls and doorways), and walls at least 7 layers high
  - a doorway in the front wall (the z = ${GRID - 1} side or the wall nearest it), 3 studs wide and 5 layers high, with nothing in front of it
  - the floor inside left empty (no bricks on layer 0 inside the walls) so players can walk in and add furniture
  - windows (gaps 2 studs wide, 2 layers high, starting at layer 2), and a roof that covers the walls and steps in layer by layer
- Add details that make it come alive: steps or a path to the door, plants, a fence, a garden, a tree, things that belong with it.
- name: 1 to 4 plain words for the build, like "Bure with coconut tree".`;

const FROM_PHOTO = `

The player sent a photo of a real building, a house or a shop, to build. Build THAT building, as close to the photo as bricks allow:
- the same shape and proportions (how wide, how deep, how tall), the same number of floors, the same roof shape (flat, gable, hip) and roof colour
- the same wall colours, and doors, windows, verandahs, steps, railings, awnings, fences and plants where the photo has them
- the closest colours from the colour list; if the photo shows only the front, make the sides and back plain and matching
- still big enough to walk inside, with the doorway at the front, as above (scale it up a little if the real one is smaller)
Leave out people, animals, cars, signs, writing, logos and number plates. If the photo doesn't show a building (a person, a screen, a document, something rude or scary), set refused to true.`;

const ADD_TO = `${BASICS}

The player is standing inside or next to a build on this plot and wants to add something there (like a bed, a table and chairs, a wardrobe, a TV, a kava bowl). Answer with ONLY the new bricks for that thing.
- Put it on empty floor (. in the floor plan), near where the player stands (P), not on the player's own stud, and inside the same room as the player if they are inside walls.
- Only where there's headroom: the thing must fit under the ceiling (the number on the second plan is how many layers are free).
- Never block a doorway, and leave space to walk around it.
- Toy scale (bricks are at most 4 studs long, so join bricks for longer things): a bed is 2 × 5 studs, 1 layer (a pillow on top); a chair is 1 × 1 stud with a seat at layer 0 and a back 2 layers high; a table is 2 × 3 studs on 1-stud legs with the top at layer 1; a wardrobe is 1 × 3 studs and 4 layers high.
- Use at most ${MAX_ADD} bricks, and make it look like the real thing.
- name: 1 to 3 plain words for what you added, like "Double bed".`;

/** The giant plots on the avenue: the same bricks, but every one is much bigger, for towers. */
const MASSIVE = `

THIS IS A GIANT PLOT, and it changes the sizes above: every stud is ${(0.4 * BIG_SCALE).toFixed(0)} m and every brick ${(0.48 * BIG_SCALE).toFixed(1)} m tall, so the plot is ${(GRID * 0.4 * BIG_SCALE).toFixed(0)} m square, layers go from 0 to ${BIG_LAYERS - 1}, and a player is only about 1.5 bricks tall. Build something MASSIVE that towers over the street:
- A tall building (a tower, hotel, office block, apartments) uses 30 to ${BIG_LAYERS} layers; a wide one (a stadium, castle, mall) fills most of the plot. Always far bigger than a house.
- Hollow: only the outside walls, one stud thick, with bricks ${MAX_SIZE} studs long, about 16 to 20 bricks for each layer, so the whole height fits in ${MAX_BRICKS} bricks. Plan the brick count before you start, and finish the top.
- Windows are bands or columns of sky blue or navy bricks in the walls (no gaps needed above the ground floor). Make it step in, or change colour, as it goes up, and give it a real top: a flat roof made of ${MAX_SIZE} × ${MAX_SIZE} bricks, a crown, a mast.
- The way in is a doorway at the front, 3 studs wide and 3 layers high, into an open ground floor. The rules about room sizes and wall heights above are for houses; skip them here.`;

const SCHEMA = {
  type: 'object',
  properties: {
    refused: { type: 'boolean' },
    name: { type: 'string' },
    bricks: { type: 'array', items: { type: 'array', items: { type: 'integer' } } },
  },
  required: ['refused', 'name', 'bricks'],
  additionalProperties: false,
};

/** Ask Claude for a build. Always answers (never throws): a refusal or a failure is part of the reply. */
export async function makeBricks(env: Env, prompt: string, add?: AddTo, photo?: BuildPhoto, big = false): Promise<BrickReply> {
  if (!env.ANTHROPIC_API_KEY) return { ok: false, why: 'failed' };
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    // streamed: the SDK refuses a non-streamed request this big (it could take over 10 minutes),
    // and streaming keeps the connection busy while a big build is written
    const res = await client.messages.stream({
      model: env.LOMA_MODEL || 'claude-haiku-5-5',
      max_tokens: add ? 8000 : 24000,
      // a new build is seen by everyone: medium effort for a detailed, well made build
      output_config: { effort: add ? 'low' : 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: add ? ADD_TO : NEW_BUILD + (photo ? FROM_PHOTO : '') + (big ? MASSIVE : ''),
      messages: [{
        role: 'user',
        content: add
          ? `The build on the plot now, seen from above:\n${floorPlan(add.bricks, add.at)}\n\nAdd this where the player is standing: ${prompt}`
          : photo
            ? [{ type: 'image', source: { type: 'base64', media_type: photo.type, data: photo.data } }, { type: 'text', text: `Build the building in this photo. The player says: ${prompt}` }]
            : `Build this: ${prompt}`,
      }],
    }).finalMessage();
    if (res.stop_reason === 'refusal') return { ok: false, why: 'refused' };
    const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    // a build cut off at the token limit still has every brick written before the cut
    const data = res.stop_reason === 'max_tokens' ? salvage(text) : (JSON.parse(text) as { refused?: boolean; name?: string; bricks?: unknown });
    if (data.refused) return { ok: false, why: 'refused' };
    return { ok: true, name: String(data.name ?? ''), bricks: data.bricks };
  } catch (err) {
    const status = (err as { status?: number }).status;
    console.error('brick builder:', status ?? '', (err as Error).message);
    return { ok: false, why: status === 429 || status === 529 ? 'busy' : 'failed' };
  }
}

/** What the Neighbourhood server calls through its BRICKS service binding. */
export class BrickBuilder extends WorkerEntrypoint<Env> {
  async build(prompt: string, add?: AddTo, photo?: BuildPhoto, big?: boolean): Promise<BrickReply> {
    // what the server sent is checked again here before it goes into the request
    const bricks = add ? cleanBricks(add.bricks, MAX_TOTAL, BIG_LAYERS) : null;
    const at = add && Array.isArray(add.at) ? add.at.map((v) => (Number.isInteger(v) ? Math.min(GRID - 1, Math.max(0, v)) : 0)) as [number, number] : ([0, 0] as [number, number]);
    const pic = photo && !bricks ? cleanPhoto(`data:${photo.type};base64,${photo.data}`) : null;
    if (pic && !pic.ok) return { ok: false, why: 'failed' };
    return makeBricks(this.env, String(prompt).slice(0, 200), bricks ? { bricks, at } : undefined, pic?.ok ? { type: pic.type, data: pic.data } : undefined, big === true);
  }
}
