import { normalizeBusinessLink } from "@followy/db";

/** The brand's Facebook page or website. Only real web links are clickable; brands type this themselves. */
export function BrandLink({ link }: { link: string }) {
  const href = normalizeBusinessLink(link);
  const text = link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-teal">{text}</a> : <>{text}</>;
}
