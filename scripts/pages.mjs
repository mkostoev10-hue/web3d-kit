export const pagePaths = [
	"",
	"example/",
	"studio/",
	"gallery/",
	"learn/",
	"learn/export/",
	"learn/integrations/",
];

export function siteRoot(value) {
	if (!value) return null;
	const url = URL.canParse(value) ? new URL(value) : null;
	if (
		url?.protocol !== "https:" ||
		url.href.includes("?") ||
		url.href.includes("#") ||
		url.username ||
		url.password ||
		!url.pathname.endsWith("/")
	) {
		throw new Error(
			"SITE_URL needs a public HTTPS URL ending in / without credentials, query or fragment",
		);
	}
	return url;
}

export function pageHTML(html, root, path) {
	if (!root) return html;
	const marker = '<meta name="robots" content="noindex">';
	if (!html.includes(marker)) throw new Error("Missing robots tag");
	const href = new URL(path, root).href.replaceAll("&", "&amp;");
	return html.replace(marker, () => `<link rel="canonical" href="${href}">`);
}
