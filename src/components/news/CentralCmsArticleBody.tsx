import { Fragment, type ReactNode } from "react";
import type { CmsBlock, CmsInline } from "@/lib/central-cms/cms-client";

/**
 * The body of a Central CMS story. Its blocks are plain data (text with bold, italic and web
 * links), drawn with React elements, so no CMS HTML is ever put into the page as HTML.
 */

const WEB_URL = /^https?:\/\//i;

function Inlines({ inlines }: { inlines: CmsInline[] }) {
  return (
    <>
      {inlines.map((inline, i) => {
        let node: ReactNode = inline.text;
        if (inline.italic) node = <em>{node}</em>;
        if (inline.bold) node = <strong className="font-semibold text-ink">{node}</strong>;
        if (inline.href && WEB_URL.test(inline.href)) {
          node = (
            <a
              href={inline.href}
              target="_blank"
              rel="nofollow noopener noreferrer"
              className="text-ink underline decoration-rule underline-offset-4 hover:decoration-ink"
            >
              {node}
            </a>
          );
        }
        return <Fragment key={i}>{node}</Fragment>;
      })}
    </>
  );
}

/** The drop cap the article page gives its first paragraph. */
const DROP_CAP =
  "first-letter:float-left first-letter:mr-2 first-letter:mt-1 first-letter:font-serif first-letter:text-[3.6rem] first-letter:font-semibold first-letter:leading-[0.85] first-letter:text-ink";

export default function CentralCmsArticleBody({ blocks }: { blocks: CmsBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => {
        switch (block.type) {
          case "h2":
            return (
              <h2 key={i} className="pt-4 font-serif text-[1.625rem] font-semibold leading-snug tracking-[-0.01em] text-ink">
                <Inlines inlines={block.inlines} />
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="pt-2 font-serif text-xl font-semibold leading-snug text-ink">
                <Inlines inlines={block.inlines} />
              </h3>
            );
          case "quote":
            return (
              <blockquote key={i} className="border-l-2 border-edge pl-4 italic">
                <Inlines inlines={block.inlines} />
              </blockquote>
            );
          case "ul":
          case "ol": {
            const List = block.type;
            return (
              <List key={i} className={`space-y-2 pl-6 ${block.type === "ol" ? "list-decimal" : "list-disc"}`}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inlines inlines={item} />
                  </li>
                ))}
              </List>
            );
          }
          default:
            return (
              <p key={i} className={i === 0 ? DROP_CAP : ""}>
                <Inlines inlines={block.inlines} />
              </p>
            );
        }
      })}
    </>
  );
}
