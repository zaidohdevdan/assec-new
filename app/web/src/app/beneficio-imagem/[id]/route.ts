import { getServerApiBase } from "@/lib/api";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const apiBase = getServerApiBase();

  try {
    const url = `${apiBase}/benefits/${id}`;
    const res = await fetch(url, { next: { revalidate: 60 } });
    if (!res.ok) {
      return new Response("Benefício não encontrado", { status: 404 });
    }

    const benefit = await res.json();
    const image: string | null | undefined = benefit?.image;

    if (!image) {
      return new Response("Benefício sem imagem", { status: 404 });
    }

    // 1. URL pública externa
    if (
      image.startsWith("http") &&
      !image.includes("localhost") &&
      !image.includes("127.0.0.1") &&
      !image.includes("backend:")
    ) {
      return Response.redirect(image);
    }

    // 2. Data URL (base64 salvo no banco)
    if (image.startsWith("data:")) {
      const matches = image.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
      if (!matches) {
        return new Response("Formato de imagem inválido", { status: 400 });
      }

      const contentType = matches[1];
      const base64Data = matches[2];
      const buffer = Buffer.from(base64Data, "base64");

      return new Response(buffer, {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400, s-maxage=86400",
        },
      });
    }

    // 3. Caminho relativo no backend
    if (image.startsWith("/")) {
      const imageRes = await fetch(`${apiBase}${image}`);
      if (imageRes.ok) {
        const imageBuffer = await imageRes.arrayBuffer();
        return new Response(imageBuffer, {
          headers: {
            "Content-Type": imageRes.headers.get("Content-Type") || "image/jpeg",
            "Cache-Control": "public, max-age=86400, s-maxage=86400",
          },
        });
      }
    }

    return new Response("Imagem não suportada", { status: 400 });
  } catch (err) {
    console.error("[BenefitImageAPI] Error serving benefit image:", err);
    return new Response("Erro interno do servidor", { status: 500 });
  }
}
