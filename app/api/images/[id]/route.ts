import { prisma } from "@/lib/prisma";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const image = await prisma.foodImage.findUnique({
    where: { id: (await params).id },
  });
  return image
    ? new Response(new Uint8Array(image.webp), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
