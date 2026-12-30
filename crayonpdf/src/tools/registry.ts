import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { FileKind } from '../lib/files';
import { HAS_SERVER } from '../lib/history';

export interface ToolProps {
  /** Files handed over from the home screen. */
  initialFiles: File[];
  toolId: string;
  /** The open PDF to use, for the reader. */
  doc?: string | null;
}
export interface Tool {
  id: string;
  name: string;
  blurb: string;
  /** Extra words people search for. */
  keywords: string;
  color: string;
  /** Icon line art, on a 24x24 grid. */
  icon: string;
}
export interface ReadyTool extends Tool {
  accepts: FileKind;
  /** Sends files to the conversion server. */
  server?: boolean;
  Component: LazyExoticComponent<ComponentType<ToolProps>>;
}

export const READY: ReadyTool[] = [
  {
    id: 'view', name: 'View PDF', blurb: 'Read, search, share and print',
    keywords: 'open reader viewer find text save zoom password', color: '#0f766e', accepts: 'pdf',
    icon: 'M12 6.500C10 5 7 4.500 4 4.500v13c3 0 6 .5 8 2 2-1.500 5-2 8-2v-13c-3 0-6 .5-8 2zM12 6.500v13',
    Component: lazy(() => import('./ViewTool')),
  },
  {
    id: 'edit', name: 'Edit PDF', blurb: 'Write, draw, sign and rearrange',
    keywords: 'annotate text highlight underline watermark numbers date tick signature sign rotate delete reorder pages fill shapes arrow', color: '#a16207', accepts: 'pdf',
    icon: 'M4 20l1-4.500L16 4.500l3.5 3.500L8.5 19zM13.5 7l3.5 3.5',
    Component: lazy(() => import('./EditTool')),
  },
  {
    id: 'scan', name: 'Scan', blurb: 'Paper to a clean PDF or JPG, with your camera',
    keywords: 'camera document photo capture scanner crop pdf jpg image paper receipt', color: '#b02a75', accepts: 'image',
    icon: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5',
    Component: lazy(() => import('./ScanTool')),
  },
  {
    id: 'merge', name: 'Merge PDF', blurb: 'Join files into one, in the order you want',
    keywords: 'combine join append together', color: '#cf3325', accepts: 'pdf',
    icon: 'M4 4h7v7H4zM13 13h7v7h-7zM14 7.5h3.5V10M10 16.5H6.500V14',
    Component: lazy(() => import('./MergeTool')),
  },
  {
    id: 'split', name: 'Split PDF', blurb: 'Pull out pages or cut a file into parts',
    keywords: 'separate extract pages cut divide', color: '#b85000', accepts: 'pdf',
    icon: 'M6 3h12v6M6 9V3M6 15v6h12v-6M3 12h3M9 12h2M14 12h2M19 12h2',
    Component: lazy(() => import('./SplitTool')),
  },
  {
    id: 'compress', name: 'Compress PDF', blurb: 'Make files smaller, or hit a size limit',
    keywords: 'shrink reduce size kb mb target email', color: '#7c3aed', accepts: 'pdf',
    icon: 'M12 3v6M9 6.5 12 9.5l3-3M12 21v-6M9 17.5l3-3 3 3M4 12h16',
    Component: lazy(() => import('./CompressTool')),
  },
  {
    id: 'jpg-to-pdf', name: 'JPG to PDF', blurb: 'Turn photos into a tidy document',
    keywords: 'image picture photo png webp convert jpeg', color: '#15803d', accepts: 'image',
    icon: 'M4 5h16v14H4zM4 16l4.5-5 4 4 2.5-2.500L20 17M15.5 9h.01',
    Component: lazy(() => import('./JpgToPdfTool')),
  },
  {
    id: 'pdf-to-jpg', name: 'PDF to JPG', blurb: 'Save pages as pictures',
    keywords: 'image picture photo export convert jpeg render', color: '#2563c9', accepts: 'pdf',
    icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 17l2.5-3 2 2 1.5-1.500M10 10.500h.01',
    Component: lazy(() => import('./PdfToJpgTool')),
  },
  {
    id: 'office-to-pdf', name: 'Word/PowerPoint to PDF', blurb: 'Documents and slides, ready to send',
    keywords: 'office doc docx ppt pptx word powerpoint slides convert document', color: '#1d4fc4', accepts: 'office', server: HAS_SERVER,
    icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h4',
    Component: lazy(() => import('./OfficeToPdfTool')),
  },
  {
    id: 'pdf-to-office', name: 'PDF to Word/PowerPoint', blurb: 'Get text you can change, best effort',
    keywords: 'office doc docx ppt pptx word powerpoint slides convert editable document', color: '#be4313', accepts: 'pdf', server: HAS_SERVER,
    icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 15l3-3 3 3M12 12v6',
    Component: lazy(() => import('./PdfToOfficeTool')),
  },
  {
    id: 'protect', name: 'Protect PDF', blurb: 'Put a password on a PDF',
    keywords: 'password lock encrypt secure security private add', color: '#a2185f', accepts: 'pdf',
    icon: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11M12 15v2',
    Component: lazy(() => import('./ProtectTool')),
  },
  {
    id: 'unlock', name: 'Unlock PDF', blurb: 'Remove a password you know',
    keywords: 'password security restriction decrypt protected', color: '#475569', accepts: 'pdf', server: HAS_SERVER,
    icon: 'M6 11h12v9H6zM8.5 11V7.500A3.5 3.5 0 0 1 15 5.700M12 15v2',
    Component: lazy(() => import('./UnlockTool')),
  },
  {
    id: 'resize', name: 'Resize image', blurb: 'By pixels, percent or file size',
    keywords: 'photo picture scale convert png webp jpg jpeg kb mb shrink', color: '#0e7490', accepts: 'image',
    icon: 'M4 4h16v16H4zM8 16l8-8M12 8h4v4M12 16H8v-4',
    Component: lazy(() => import('./ResizeTool')),
  },
];

/** How the home screen sorts them. */
export const GROUPS = [
  { name: 'Read and edit', tools: ['view', 'edit', 'scan', 'protect', 'unlock'] },
  { name: 'Organise', tools: ['merge', 'split', 'compress', 'resize'] },
  { name: 'Convert', tools: ['jpg-to-pdf', 'pdf-to-jpg', 'office-to-pdf', 'pdf-to-office'] },
];

export const matches = (tool: Tool, query: string) => {
  const text = `${tool.name} ${tool.blurb} ${tool.keywords}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};
