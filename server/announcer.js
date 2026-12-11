// Posts the go-live message to Discord once per new Twitch stream.
import { ANNOUNCE_POLL_MS } from './config.js';
import * as settings from './settings.js';
import * as twitch from './twitch.js';
import * as discord from './discord.js';

const fill = (template, s, login) => template
  .replaceAll('{name}', s.user_name).replaceAll('{title}', s.title)
  .replaceAll('{game}', s.game_name).replaceAll('{url}', `https://twitch.tv/${login}`);

async function check() {
  const { discord: d, twitch: t, state } = settings.get();
  if (!d.liveAnnounce || !d.webhookUrl || !twitch.configured()) return;
  try {
    const stream = await twitch.getLiveStream();
    if (stream && stream.id !== state.lastAnnouncedStreamId) {
      await discord.postWebhook(fill(d.liveMessage, stream, t.channel));
      settings.setState({ lastAnnouncedStreamId: stream.id });
      console.log(`[announce] posted go-live for stream ${stream.id}`);
    }
  } catch (e) { console.warn('[announce]', e.message); }
}

export function startAnnouncer() {
  setInterval(check, ANNOUNCE_POLL_MS).unref();
}
