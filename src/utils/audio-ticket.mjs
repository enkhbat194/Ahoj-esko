import { createHmac } from 'node:crypto';
export function issueAudioTicket(secret, now = Math.floor(Date.now()/1000)) {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/i.test(secret)) return null;
  const expires = now + 600;
  const signature = createHmac('sha256', Buffer.from(secret, 'hex')).update(`v1|/v1/phonetics|${expires}`).digest('hex');
  return { ticket: `v1.${expires}.${signature}`, expires };
}
