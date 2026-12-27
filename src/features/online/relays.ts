import type { Bus } from '@/core/sync/net/bus';
import { realClock } from '@/core/sync/net/clock';
import { MqttBus } from '@/core/sync/net/mqtt';
import { NostrBus } from '@/core/sync/net/nostr';
import { meetingPoints, relayServers } from './config';

/** Every place on the internet or the home network where a table can be found. `extra` comes with an invite link. */
export function relayBuses(extra?: string | null): Bus[] {
  return [
    ...relayServers(extra).map((server) => new MqttBus(server, realClock)),
    ...meetingPoints().map((url) => new NostrBus(url, realClock)),
  ];
}
