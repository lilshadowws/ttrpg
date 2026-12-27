import { newId } from '@/core/ids';
import { randomBytes, toHex, utf8 } from '@/core/sync/net/bytes';
import { realClock } from '@/core/sync/net/clock';
import { iceServers } from './config';
import { relayBuses } from './relays';

/** Tries every way to reach other people from this device, so that someone can see what works before the game. */
export interface RelayResult {
  label: string;
  state: 'trying' | 'works' | 'fails';
  /** Round trip in milliseconds. */
  delay?: number;
}

export interface TestResult {
  relays: RelayResult[];
  /** Can this browser learn its public address? Without it, only relays carry messages. */
  direct: 'trying' | 'likely' | 'unlikely';
  done: boolean;
}

/** The free relays can take many seconds before they answer for the first time. */
const PATIENCE = 20_000;
const DIRECT_PATIENCE = 7_500;
const AGAIN = 2_000;

/** Sends a message to ourselves over each relay. Calls `show` after every change. Returns a way to stop. */
export function testConnection(show: (result: TestResult) => void): () => void {
  const buses = relayBuses();
  const result: TestResult = {
    relays: buses.map((bus) => ({ label: bus.label, state: 'trying' })),
    direct: 'trying',
    done: false,
  };
  let stopped = false;
  const update = () => {
    if (stopped) return;
    result.done =
      result.direct !== 'trying' && result.relays.every((relay) => relay.state !== 'trying');
    show({ ...result, relays: result.relays.map((relay) => ({ ...relay })) });
  };

  const topic = toHex(randomBytes(12));
  buses.forEach((bus, index) => {
    const relay = result.relays[index];
    const token = newId();
    let sentAt = 0;
    const send = () => {
      if (stopped || relay.state !== 'trying') return;
      sentAt = realClock.now();
      bus.publish(topic, utf8(token));
      // A message can get lost while the relay is still settling in.
      realClock.after(AGAIN, send);
    };
    bus.listen(topic);
    bus.start({
      onChange: () => {
        // The relay confirms the subscription a moment after the connection, so give it time.
        if (bus.up && !sentAt) realClock.after(400, send);
      },
      onPacket: (_topic, packet) => {
        if (relay.state !== 'trying' || new TextDecoder().decode(packet) !== token) return;
        relay.state = 'works';
        relay.delay = Math.round(realClock.now() - sentAt);
        bus.stop();
        update();
      },
    });
  });
  void canGoDirect().then((possible) => {
    result.direct = possible ? 'likely' : 'unlikely';
    update();
  });
  const cancel = realClock.after(PATIENCE, () => {
    for (const relay of result.relays) if (relay.state === 'trying') relay.state = 'fails';
    for (const bus of buses) bus.stop();
    update();
  });
  update();
  return () => {
    stopped = true;
    cancel();
    for (const bus of buses) bus.stop();
  };
}

async function canGoDirect(): Promise<boolean> {
  if (typeof RTCPeerConnection === 'undefined') return false;
  const connection = new RTCPeerConnection({ iceServers: iceServers() });
  try {
    return await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), DIRECT_PATIENCE);
      connection.onicecandidate = ({ candidate }) => {
        if (candidate?.type === 'srflx') {
          clearTimeout(timer);
          resolve(true);
        } else if (!candidate) {
          clearTimeout(timer);
          resolve(false);
        }
      };
      connection.createDataChannel('test');
      connection.setLocalDescription().catch(() => resolve(false));
    });
  } finally {
    connection.onicecandidate = null;
    connection.close();
  }
}
