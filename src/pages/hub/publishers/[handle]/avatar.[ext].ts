/** A publisher's uploaded avatar, copied from the registry into the build (never loaded from elsewhere). */
import type { APIRoute } from 'astro';
import { hub } from '../../../../lib/hub/data';

export function getStaticPaths() {
  return (hub.registry?.publishers ?? [])
    .filter((publisher) => publisher.avatar === 'png' || publisher.avatar === 'jpg')
    .map((publisher) => ({ params: { handle: publisher.handle, ext: publisher.avatar as string } }));
}

export const GET: APIRoute = ({ params }) => {
  const bytes = hub.avatarFile(String(params.handle), String(params.ext));
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': params.ext === 'png' ? 'image/png' : 'image/jpeg' } });
};
