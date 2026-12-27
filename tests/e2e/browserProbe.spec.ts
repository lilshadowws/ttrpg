import { test } from '@playwright/test';

/** Temporary: the same relays, from inside a browser. */
test('how the relays answer a browser', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const mode of ['blank page', 'the app', 'one by one']) {
    const page = await (await browser.newContext()).newPage();
    page.on('console', (message) => console.log('   console:', message.text().slice(0, 300)));
    await page.goto(mode === 'the app' ? '/#/online' : '/favicon.svg');
    const lines = await page.evaluate(async (single) => {
      const urls = [
        'wss://broker.emqx.io:8084/mqtt',
        'wss://broker.hivemq.com:8884/mqtt',
        'wss://test.mosquitto.org:8081/mqtt',
        'wss://public.cloud.shiftr.io',
        'wss://broker.connectmq.com:8084/mqtt',
      ];
      const one = (url: string) =>
        new Promise<string>((resolve) => {
          const start = performance.now();
          const socket = new WebSocket(url, 'mqtt');
          const log: string[] = [];
          const add = (text: string) => log.push(`${text}@${Math.round(performance.now() - start)}`);
          const done = () => resolve(`${url}: ${log.join(' ')}`);
          socket.binaryType = 'arraybuffer';
          socket.onopen = () => {
            add('open');
            const text = (value: string) => [0, value.length, ...[...value].map((c) => c.charCodeAt(0))];
            const login = url.includes('shiftr') ? [...text('public'), ...text('public')] : [];
            const body = [...text('MQTT'), 4, login.length ? 0xc2 : 2, 0, 150, ...text(`tt${String(performance.now()).replace('.', '')}`), ...login];
            socket.send(Uint8Array.from([0x10, body.length, ...body]));
          };
          socket.onmessage = (event) => {
            add(`data ${[...new Uint8Array(event.data as ArrayBuffer)].join(',')}`);
            socket.close();
            done();
          };
          socket.onerror = () => add('error');
          socket.onclose = (event) => {
            add(`closed ${event.code} ${event.reason}`);
            done();
          };
          setTimeout(() => (add('gave up'), done()), 20_000);
        });
      if (!single) return Promise.all(urls.map(one));
      const out: string[] = [];
      for (const url of urls) out.push(await one(url));
      return out;
    }, mode === 'one by one');
    console.log([mode, ...lines].join('\n   '));
  }
});
