import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { canServe, currentStaff } from "@/lib/staff";
import { prisma } from "@/lib/prisma";
export async function POST(req: NextRequest) {
  const restaurantId = req.nextUrl.searchParams.get("restaurant") || "";
  if (!canServe(await currentStaff(), restaurantId, ["reception"]))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const limit = 4 * 1024 * 1024;
  const reader = req.body?.getReader();
  if (!reader)
    return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      return NextResponse.json(
        { error: "Choose a photo under 4 MiB." },
        { status: 413 },
      );
    }
    chunks.push(value);
  }
  let data: Buffer;
  try {
    const image = sharp(Buffer.concat(chunks), {
      limitInputPixels: 24_000_000,
    });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format || "")) throw new Error();
    data = await image
      .rotate()
      .resize({
        width: 1000,
        height: 1000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    return NextResponse.json(
      { error: "Choose a valid JPEG, PNG or WebP photo under 24 megapixels." },
      { status: 400 },
    );
  }
  const image = await prisma.foodImage.create({
    data: { restaurantId, webp: data },
    select: { id: true },
  });
  return NextResponse.json({ url: "/api/images/" + image.id }, { status: 201 });
}
