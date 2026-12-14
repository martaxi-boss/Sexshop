"""Prevent the obsolete upstream store from returning to the local source."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "apps/ecommerce-shop-demo"
OVERLAY = ROOT / "overrides/apps/ecommerce-shop-demo"
RETIRED_PATHS = [
    "src/components/announcement-bar/announcement-bar.scss",
    "src/components/announcement-bar/announcement-bar.tsx",
    "src/components/cart/cart-line-item.scss",
    "src/components/cart/cart-line-item.tsx",
    "src/components/cart/cart-provider.tsx",
    "src/components/cart/cart-sheet.scss",
    "src/components/cart/cart-sheet.tsx",
    "src/components/cart/cart-store.ts",
    "src/components/cart/cart-view.scss",
    "src/components/cart/cart-view.tsx",
    "src/components/cart/checkout-button.tsx",
    "src/components/cart/shipping-progress.scss",
    "src/components/cart/shipping-progress.tsx",
    "src/components/catalog-header/catalog-header.scss",
    "src/components/catalog-header/catalog-header.tsx",
    "src/components/catalog-toolbar/catalog-toolbar.scss",
    "src/components/catalog-toolbar/catalog-toolbar.tsx",
    "src/components/currency/actions.ts",
    "src/components/currency/currency-provider.tsx",
    "src/components/currency/currency-switcher.scss",
    "src/components/currency/currency-switcher.tsx",
    "src/components/currency/money.tsx",
    "src/components/home/category-tiles/category-tiles.scss",
    "src/components/home/category-tiles/category-tiles.tsx",
    "src/components/home/editorial/editorial.scss",
    "src/components/home/editorial/editorial.tsx",
    "src/components/home/hero/hero.scss",
    "src/components/home/hero/hero.tsx",
    "src/components/home/manifesto/manifesto.scss",
    "src/components/home/manifesto/manifesto.tsx",
    "src/components/home/split-banners/split-banners.scss",
    "src/components/home/split-banners/split-banners.tsx",
    "src/components/home/testimonials/testimonials.scss",
    "src/components/home/testimonials/testimonials.tsx",
    "src/components/json-ld/json-ld.tsx",
    "src/components/newsletter/actions.ts",
    "src/components/newsletter/newsletter-form.scss",
    "src/components/newsletter/newsletter-form.tsx",
    "src/components/nonce-provider/nonce-provider.tsx",
    "src/components/page-skeleton/page-skeleton.scss",
    "src/components/page-skeleton/page-skeleton.tsx",
    "src/components/price/price.scss",
    "src/components/price/price.tsx",
    "src/components/product-card/product-card.scss",
    "src/components/product-card/product-card.tsx",
    "src/components/product-details/product-details.scss",
    "src/components/product-details/product-details.tsx",
    "src/components/product-gallery/product-gallery.scss",
    "src/components/product-gallery/product-gallery.tsx",
    "src/components/product-grid/product-grid.scss",
    "src/components/product-grid/product-grid.tsx",
    "src/components/product-purchase/product-purchase.scss",
    "src/components/product-purchase/product-purchase.tsx",
    "src/components/product-rail/product-rail.scss",
    "src/components/product-rail/product-rail.tsx",
    "src/components/section-heading/section-heading.scss",
    "src/components/section-heading/section-heading.tsx",
    "src/components/site-breadcrumb/site-breadcrumb.scss",
    "src/components/site-breadcrumb/site-breadcrumb.tsx",
    "src/components/site-footer/site-footer.scss",
    "src/components/site-footer/site-footer.tsx",
    "src/components/site-header/site-header.scss",
    "src/components/site-header/site-header.tsx",
    "src/components/sort-select/sort-select.scss",
    "src/components/sort-select/sort-select.tsx",
    "src/env.ts",
    "src/lib/catalog/collections.ts",
    "src/lib/catalog/index.ts",
    "src/lib/catalog/labels.ts",
    "src/lib/catalog/products.ts",
    "src/lib/catalog/query.ts",
    "src/lib/catalog/types.ts",
    "src/lib/currency.ts",
    "src/lib/cx.ts",
    "src/lib/metadata.ts",
    "src/lib/policies.ts",
    "src/lib/routes.ts",
    "src/lib/seo.ts",
    "src/lib/site.ts",
    "src/styles/abstracts/_functions.scss",
    "src/styles/abstracts/_index.scss",
    "src/styles/base/_elements.scss",
    "src/styles/base/_theme.scss",
    "src/styles/globals.scss",
    "src/styles/layout/_page.scss",
    "src/styles/layout/_section.scss",
    "src/styles/layout/_shell.scss"
]

class SourceHygiene(unittest.TestCase):
    def test_retired_paths_are_absent(self):
        for relative in RETIRED_PATHS:
            for parent in (APP, OVERLAY):
                self.assertFalse((parent / relative).exists(), str(parent / relative))
        self.assertFalse((ROOT / "scripts/assemble-nuvi.sh").exists())

    def test_no_template_dependency_or_import(self):
        manifest = json.loads((APP / "package.json").read_text())
        dependencies = set(manifest.get("dependencies", {})) | set(manifest.get("devDependencies", {}))
        self.assertFalse(dependencies & {"@nuvui/icons", "@nuvui/react", "valibot", "sass"})
        root_manifest = json.loads((ROOT / "package.json").read_text())
        self.assertFalse(set(root_manifest.get("devDependencies", {})) &
                         {"stylelint", "stylelint-config-standard-scss"})
        self.assertNotIn("stylelint", root_manifest["scripts"]["lint"])
        lock = (ROOT / "pnpm-lock.yaml").read_text()
        self.assertNotIn("@nuvui/", lock)
        for parent in (APP, OVERLAY):
            for source in (parent / "src").rglob("*"):
                if source.is_file():
                    self.assertNotEqual(source.suffix, ".scss", str(source))
                    if source.suffix in {".ts", ".tsx", ".mjs", ".css"}:
                        content = source.read_text()
                        self.assertNotIn("@nuvui/", content, str(source))

    def test_local_assembly_only(self):
        source = (ROOT / "scripts/assemble-sevelora.sh").read_text()
        self.assertNotIn("git clone", source)
        self.assertNotIn("rsync --delete", source)
        self.assertEqual((APP / "src/lib/known-paths.ts").read_bytes(),
                         (OVERLAY / "src/lib/known-paths.ts").read_bytes())

if __name__ == "__main__":
    unittest.main()
