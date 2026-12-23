import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CatalogShell } from "@/components/catalog/CatalogShell";
import { CatalogLoading } from "@/components/catalog/CatalogLoading";
import { fetchBinder } from "@/server/binder";
import { BinderGrid } from "./BinderGrid";

export default function Page({ params }: PageProps<"/me/sets/[code]">) {
  return (
    <Suspense fallback={<CatalogLoading />}>
      <BinderPage params={params} />
    </Suspense>
  );
}

async function BinderPage({
  params,
}: Pick<PageProps<"/me/sets/[code]">, "params">) {
  const { code } = await params;
  const binder = await fetchBinder(code);
  if (!binder) notFound();

  return (
    <CatalogShell
      eyebrow={`Binder · ${binder.code}`}
      title={binder.setName}
      description="Every card in the set, in order. Tap a missing card to add it to your want list, and tap it again to take it off."
    >
      <BinderGrid binder={binder} />
    </CatalogShell>
  );
}
