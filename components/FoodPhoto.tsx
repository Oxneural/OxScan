"use client";
import Image, { type ImageProps } from "next/image";
import { useState } from "react";
const placeholder = "/images/placeholder-food.jpg";
export default function FoodPhoto({ src, alt = "", ...props }: ImageProps) {
  const [broken, setBroken] = useState<ImageProps["src"]>();
  const supported =
    typeof src !== "string" ||
    /^\/(?!\/)|^https:\/\/images\.unsplash\.com\//.test(src);
  return (
    <Image
      {...props}
      alt={alt}
      src={supported && broken !== src && src ? src : placeholder}
      onError={() => setBroken(src)}
    />
  );
}
