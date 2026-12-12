"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Markdown } from "@tiptap/markdown";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  SquareCode,
  Strikethrough,
  Undo2,
  Unlink,
} from "lucide-react";
import { uploadImage } from "./upload";

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the selection in the editor while clicking the toolbar.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-md transition-colors disabled:opacity-35 ${active ? "bg-ink text-on-ink" : "text-ink-2 hover:bg-paper-2"}`}
    >
      {children}
    </button>
  );
}

const Sep = () => <span aria-hidden className="mx-1 h-5 w-px bg-line" />;

function Toolbar({ editor, onImage, uploading }: { editor: Editor; onImage: () => void; uploading: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      p: e.isActive("paragraph"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      ul: e.isActive("bulletList"),
      ol: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", prev ?? "https://");
    if (url === null) return;
    if (!url.trim() || url === "https://") return chain().extendMarkRange("link").unsetLink().run();
    if (!/^(https?:\/\/|\/|#|mailto:)/i.test(url.trim())) return window.alert("Use a link that starts with https://, / or mailto:");
    chain().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  return (
    <div role="toolbar" aria-label="Formatting" className="sticky top-[var(--admin-bar-h)] z-10 flex flex-wrap items-center gap-0.5 border-b border-line bg-surface/95 px-2 py-1.5 backdrop-blur">
      <ToolButton label="Paragraph" active={s.p} onClick={() => chain().setParagraph().run()}>
        <Pilcrow size={16} />
      </ToolButton>
      <ToolButton label="Heading (Ctrl+Alt+2)" active={s.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
        <Heading2 size={16} />
      </ToolButton>
      <ToolButton label="Subheading (Ctrl+Alt+3)" active={s.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>
        <Heading3 size={16} />
      </ToolButton>
      <Sep />
      <ToolButton label="Bold (Ctrl+B)" active={s.bold} onClick={() => chain().toggleBold().run()}>
        <Bold size={16} />
      </ToolButton>
      <ToolButton label="Italic (Ctrl+I)" active={s.italic} onClick={() => chain().toggleItalic().run()}>
        <Italic size={16} />
      </ToolButton>
      <ToolButton label="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()}>
        <Strikethrough size={16} />
      </ToolButton>
      <ToolButton label="Inline code (Ctrl+E)" active={s.code} onClick={() => chain().toggleCode().run()}>
        <Code size={16} />
      </ToolButton>
      <ToolButton label={s.link ? "Edit link" : "Add link"} active={s.link} onClick={setLink}>
        <Link2 size={16} />
      </ToolButton>
      {s.link && (
        <ToolButton label="Remove link" onClick={() => chain().extendMarkRange("link").unsetLink().run()}>
          <Unlink size={16} />
        </ToolButton>
      )}
      <Sep />
      <ToolButton label="Bulleted list" active={s.ul} onClick={() => chain().toggleBulletList().run()}>
        <List size={16} />
      </ToolButton>
      <ToolButton label="Numbered list" active={s.ol} onClick={() => chain().toggleOrderedList().run()}>
        <ListOrdered size={16} />
      </ToolButton>
      <ToolButton label="Quote" active={s.quote} onClick={() => chain().toggleBlockquote().run()}>
        <Quote size={16} />
      </ToolButton>
      <ToolButton label="Code block" active={s.codeBlock} onClick={() => chain().toggleCodeBlock().run()}>
        <SquareCode size={16} />
      </ToolButton>
      <ToolButton label="Divider" onClick={() => chain().setHorizontalRule().run()}>
        <Minus size={16} />
      </ToolButton>
      <ToolButton label="Insert image" disabled={uploading} onClick={onImage}>
        <ImagePlus size={16} />
      </ToolButton>
      <span className="ml-auto flex">
        <ToolButton label="Undo (Ctrl+Z)" disabled={!s.undo} onClick={() => chain().undo().run()}>
          <Undo2 size={16} />
        </ToolButton>
        <ToolButton label="Redo (Ctrl+Shift+Z)" disabled={!s.redo} onClick={() => chain().redo().run()}>
          <Redo2 size={16} />
        </ToolButton>
      </span>
    </div>
  );
}

export function RichEditor({ initial, onChange, onError }: { initial: string; onChange: (markdown: string) => void; onError: (message: string) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const onChangeRef = useRef(onChange);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onChangeRef.current = onChange;
    onErrorRef.current = onError;
  });

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        underline: false, // Markdown has no underline.
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Image.configure({ HTMLAttributes: { loading: "lazy" } }),
      Placeholder.configure({ placeholder: "Write your story… Type ## for a heading, - for a list, > for a quote." }),
      CharacterCount,
      Markdown,
    ],
    content: initial,
    contentType: "markdown",
    editorProps: {
      attributes: { class: "prose-post min-h-[420px] px-6 py-8 outline-none sm:px-10", "aria-label": "Post body" },
      // Dropped or pasted image files are uploaded and inserted where they land.
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void insertImages(files, pos);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        void insertImages(files);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.getMarkdown()),
  });

  async function insertImages(files: File[], pos?: number) {
    if (!editor) return;
    setUploading(true);
    try {
      for (const file of files) {
        const url = await uploadImage(file);
        const alt = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
        const node = { type: "image", attrs: { src: url, alt } };
        if (pos != null) editor.chain().focus().insertContentAt(pos, node).run();
        else editor.chain().focus().insertContent(node).run();
      }
    } catch (e) {
      onErrorRef.current(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  const words = editor?.storage.characterCount.words() ?? 0;

  return (
    <div className="overflow-clip rounded-xl border border-line bg-surface">
      {editor ? <Toolbar editor={editor} onImage={() => fileInput.current?.click()} uploading={uploading} /> : <div className="h-[45px] border-b border-line" />}
      <EditorContent editor={editor} />
      <div className="flex items-center justify-between border-t border-line px-4 py-2 font-mono text-[12px] text-faint">
        <span>{uploading ? "Uploading image…" : "Markdown · drop or paste images to upload"}</span>
        <span className="num">
          {words} words · {Math.max(1, Math.round(words / 220))} min read
        </span>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void insertImages(files);
        }}
      />
    </div>
  );
}
