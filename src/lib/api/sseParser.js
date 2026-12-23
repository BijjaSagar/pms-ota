// Pure Server-Sent Events parser (WHATWG "event stream interpretation"), no browser or app imports,
// so it can be unit-tested in plain Node.
//
//   const parser = createSseParser();
//   for (const frame of parser.push(textChunk)) { frame.event, frame.data, frame.id }
//
// - Lines may end with \n, \r\n or \r; a line ending split across two chunks is handled.
// - Lines starting with ':' are comments (server heartbeats) and are ignored.
// - Multiple `data:` lines are joined with '\n'. A block with no data is not dispatched.
// - `retry:` (digits only) updates parser.retry (the server's suggested reconnect delay, ms).
// - An incomplete block at end of stream is discarded (per spec): call reset() before reusing.

const MAX_BUFFER_CHARS = 1024 * 1024; // a single line over 1 MB means a broken stream

export function createSseParser() {
  let buffer = '';
  let firstChunk = true;
  let eventName = '';
  let dataLines = [];
  let lastEventId = '';

  const parser = {
    /** Suggested reconnect delay from the last `retry:` field, or null. */
    retry: null,

    /** Feeds a decoded text chunk; returns the complete frames it finished. */
    push(chunk) {
      const frames = [];
      if (typeof chunk !== 'string' || chunk.length === 0) return frames;
      if (firstChunk) {
        firstChunk = false;
        if (chunk.charCodeAt(0) === 0xfeff) chunk = chunk.slice(1);
      }
      buffer += chunk;

      let start = 0;
      let i = 0;
      while (i < buffer.length) {
        const code = buffer.charCodeAt(i);
        if (code !== 10 && code !== 13) {
          i += 1;
          continue;
        }
        // A trailing \r may be the first half of \r\n — wait for the next chunk to decide.
        if (code === 13 && i + 1 === buffer.length) break;
        const line = buffer.slice(start, i);
        i += code === 13 && buffer.charCodeAt(i + 1) === 10 ? 2 : 1;
        start = i;
        processLine(line, frames);
      }
      buffer = buffer.slice(start);
      if (buffer.length > MAX_BUFFER_CHARS) buffer = '';
      return frames;
    },

    /** Drops any partial state (call when a new connection starts). */
    reset() {
      buffer = '';
      firstChunk = true;
      eventName = '';
      dataLines = [];
    },
  };

  function processLine(line, frames) {
    if (line === '') {
      if (dataLines.length > 0) {
        frames.push({ event: eventName || 'message', data: dataLines.join('\n'), id: lastEventId });
      }
      eventName = '';
      dataLines = [];
      return;
    }
    if (line.charCodeAt(0) === 58) return; // ':' comment / heartbeat

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.charCodeAt(0) === 32) value = value.slice(1);

    switch (field) {
      case 'event':
        eventName = value;
        break;
      case 'data':
        dataLines.push(value);
        break;
      case 'id':
        if (!value.includes('\u0000')) lastEventId = value;
        break;
      case 'retry':
        if (/^\d+$/.test(value)) parser.retry = Number(value);
        break;
      default:
        break; // unknown fields are ignored
    }
  }

  return parser;
}
