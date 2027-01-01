import { Plugin, TextSelection, type Transaction } from "@tiptap/pm/state";
import { Node, ReactNodeViewRenderer, type Editor } from "@tiptap/react";
import { addImage } from "../lib/noteImages";
import { showError } from "../lib/toast";
import NoteImageView, { CONTROL_ATTRIBUTE } from "./NoteImageView";

const ID_ATTRIBUTE = "data-note-image";

const imagesIn = (files: FileList) =>
  [...files].filter((file) => file.type.startsWith("image/"));

/**
 * Puts the cursor below the image. Otherwise the image can be selected once it is added,
 * and typing would replace it.
 */
function continueBelow(tr: Transaction, id: string) {
  let end: number | undefined;
  tr.doc.descendants((node, pos) => {
    if (node.type.name === "image" && node.attrs.id === id) end = pos + node.nodeSize;
    return end === undefined;
  });
  if (end === undefined) return true;
  if (!tr.doc.resolve(end).nodeAfter?.isTextblock) {
    tr.insert(end, tr.doc.type.schema.nodes.paragraph.create());
  }
  tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView();
  return true;
}

/** Adds the images at the cursor. The ones that can't be read are left out. */
export async function insertImages(editor: Editor, files: File[]) {
  const results = await Promise.allSettled(files.map(addImage));
  const ids: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      ids.push(result.value);
    } else {
      const { reason } = result;
      showError(reason instanceof Error ? reason.message : `Couldn't add the image: ${reason}`);
    }
  }
  // The user may have opened another note in the meantime.
  if (!ids.length || editor.isDestroyed) return;
  editor
    .chain()
    .focus()
    .insertContent(ids.map((id) => ({ type: "image", attrs: { id } })))
    .command(({ tr }) => continueBelow(tr, ids[ids.length - 1]))
    .run();
}

/**
 * An image kept in Omnify's database. Images on websites are left out when pasting,
 * because loading them would tell the website each time the note is opened.
 */
export const NoteImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute(ID_ATTRIBUTE),
        renderHTML: ({ id }) => ({ [ID_ATTRIBUTE]: id }),
      },
      width: {
        default: null,
        parseHTML: (element) => Number(element.getAttribute("data-width")) || null,
        renderHTML: ({ width }) => (width ? { "data-width": width } : {}),
      },
      caption: {
        default: "",
        parseHTML: (element) => element.getAttribute("alt") ?? "",
        renderHTML: ({ caption }) => ({ alt: caption }),
      },
    };
  },

  parseHTML() {
    return [{ tag: `img[${ID_ATTRIBUTE}]` }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", HTMLAttributes];
  },

  // So a caption can be found by searching.
  renderText: ({ node }) => node.attrs.caption,

  addNodeView() {
    return ReactNodeViewRenderer(NoteImageView, {
      stopEvent: ({ event }) =>
        event.target instanceof Element && !!event.target.closest(`[${CONTROL_ATTRIBUTE}]`),
    });
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        props: {
          handlePaste(_view, { clipboardData }) {
            const images = clipboardData ? imagesIn(clipboardData.files) : [];
            // Word and Excel add a picture of the text that was copied.
            if (!images.length || clipboardData?.getData("text/plain")) return false;
            insertImages(editor, images);
            return true;
          },
          handleDrop(view, event, _slice, moved) {
            const files = event.dataTransfer?.files;
            if (moved || !files?.length) return false;
            event.preventDefault();
            const images = imagesIn(files);
            if (!images.length) {
              showError("Only images can be added to a note");
              return true;
            }
            const place = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (place) editor.commands.setTextSelection(place.pos);
            insertImages(editor, images);
            return true;
          },
        },
      }),
    ];
  },
});
