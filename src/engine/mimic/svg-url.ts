/** An SVG as a CSS image, for drawing it as a mask. */
export function svgImageUrl(svg: SVGSVGElement): string {
  const markup = new XMLSerializer().serializeToString(svg);
  return `url("data:image/svg+xml,${encodeURIComponent(markup)}")`;
}
