/** Upload inputs that exercise the naming and resizing rules. Generated, so nothing binary is committed. */
import sharp from 'sharp'

const solid = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#557755' } })

export async function mediaInputs(): Promise<{ name: string; mime: string; data: Buffer }[]> {
  const frames = Buffer.concat([await solid(600, 400).raw().toBuffer(), await solid(600, 400).negate().raw().toBuffer()])
  return [
    { name: 'My Photo (1).png', mime: 'image/png', data: await solid(1536, 1024).png().toBuffer() },
    { name: 'small.png', mime: 'image/png', data: await solid(300, 375).png().toBuffer() },
    { name: 'sideways.jpg', mime: 'image/jpeg', data: await solid(3000, 2000).jpeg().withMetadata({ orientation: 6 }).toBuffer() },
    { name: 'wide.jpeg', mime: 'image/jpeg', data: await solid(4000, 1000).jpeg().toBuffer() },
    { name: 'My Photo (1).png', mime: 'image/png', data: await solid(1024, 1280).png().toBuffer() },
    { name: 'My Photo (1).webp', mime: 'image/webp', data: await solid(500, 500).webp().toBuffer() },
    { name: 'korean: drama? "winter".v2.jpg', mime: 'image/jpeg', data: await solid(900, 900).jpeg().toBuffer() },
    { name: 'shot-9.png', mime: 'image/png', data: await solid(450, 450).png().toBuffer() },
    { name: 'shot-9.png', mime: 'image/png', data: await solid(450, 450).png().toBuffer() },
    { name: 'moving.gif', mime: 'image/gif', data: await sharp(frames, { raw: { width: 600, height: 800, channels: 3, pageHeight: 400 } }).gif().toBuffer() },
  ]
}
