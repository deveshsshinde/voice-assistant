/** OpenAPI 3.1 description of the Nook API, served at /api/openapi.json. */

const err = { $ref: '#/components/responses/Error' };
const idParam = (what: string) => ({ name: 'id', in: 'path', required: true, description: `The ${what} id.`, schema: { type: 'string' } });
const q = (name: string, description: string, schema: object) => ({ name, in: 'query', required: false, description, schema });

export function openApiDocument(version: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Nook API',
      version,
      description:
        'An unofficial API for study spaces and cool spots at Trinity College Dublin. Library opening hours are read live from the official tcd.ie pages (falling back to a bundled snapshot); busyness is crowd-sourced from students. Not affiliated with Trinity College Dublin.',
    },
    servers: [{ url: '/' }],
    paths: {
      '/api/health': { get: { summary: 'Service health', responses: { 200: { description: 'OK' } } } },
      '/api/spaces': {
        get: {
          summary: 'List study spaces with their open/closed status now',
          parameters: [
            q('open', 'Only spaces that are open (true) or closed (false) now.', { type: 'boolean' }),
            q('noise', 'Noise level.', { enum: ['silent', 'quiet', 'chatty', 'lively'] }),
            q('category', 'Kind of space.', { enum: ['library', 'room', 'sensory', 'social', 'computers', 'outdoor', 'respite'] }),
            q('campus', 'Campus area.', { enum: ['Main campus', 'East end', "St James's", 'City centre'] }),
            q('group', 'Group work allowed.', { type: 'boolean' }),
            q('q', 'Text search over name, location and description.', { type: 'string', maxLength: 80 }),
          ],
          responses: { 200: { description: 'Matching spaces' }, 400: err },
        },
      },
      '/api/spaces/{id}': {
        get: {
          summary: 'One study space: details, 7-day hours, busyness, 3D plan and 360° tour links',
          parameters: [idParam('study space')],
          responses: { 200: { description: 'The space' }, 404: err },
        },
      },
      '/api/cool-spots': {
        get: {
          summary: 'List cool spots on and near campus',
          parameters: [
            q('kind', 'Kind of spot, e.g. heritage, art, outdoor.', { type: 'string' }),
            q('booking', 'Only spots that need booking or membership (true) or not (false).', { type: 'boolean' }),
          ],
          responses: { 200: { description: 'Matching spots' }, 400: err },
        },
      },
      '/api/cool-spots/{id}': {
        get: {
          summary: 'One cool spot, with step-by-step booking guidance',
          parameters: [idParam('cool spot')],
          responses: { 200: { description: 'The spot' }, 404: err },
        },
      },
      '/api/hours': {
        get: { summary: 'Live Library opening hours parsed from tcd.ie', responses: { 200: { description: 'Schedules per library, and any per-library errors' } } },
      },
      '/api/busyness': {
        get: { summary: 'Crowd-sourced busyness for every space with recent reports (last 90 minutes)', responses: { 200: { description: 'Busyness by space id' } } },
      },
      '/api/reports': {
        post: {
          summary: 'Report how busy a study space is right now',
          description: 'Anonymous. One report per space every 10 minutes and six per hour from the same connection. IP addresses are never stored, only a salted hash used for rate limiting, deleted after 3 hours.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['spaceId', 'level'],
                  additionalProperties: false,
                  properties: { spaceId: { type: 'string' }, level: { enum: ['quiet', 'some', 'busy', 'full'] } },
                },
              },
            },
          },
          responses: { 201: { description: 'Report saved; returns the updated busyness' }, 400: err, 413: err, 415: err, 429: err },
        },
      },
    },
    components: {
      responses: {
        Error: {
          description: 'An error',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' } } } },
              },
            },
          },
        },
      },
    },
  };
}
