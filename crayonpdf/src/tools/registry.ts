import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { FileKind } from '../lib/files';

export interface ToolProps {
  /** Files handed over from the home screen. */
  initialFiles: File[];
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
  Component: LazyExoticComponent<ComponentType<ToolProps>>;
}

export const READY: ReadyTool[] = [
  {
    id: 'merge', name: 'Merge PDF', blurb: 'Join files into one, in the order you want',
    keywords: 'combine join append together', color: '#d93a2b', accepts: 'pdf',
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
];

export const PLANNED: Tool[] = [
  { id: 'compress', name: 'Compress PDF', blurb: 'Make files smaller', keywords: 'shrink reduce size kb mb', color: '#7c3aed', icon: 'M12 3v6M9 6.5 12 9.500l3-3M12 21v-6M9 17.500l3-3 3 3M4 12h16' },
  { id: 'resize', name: 'Resize image', blurb: 'By size, percent or KB', keywords: 'photo scale convert png webp jpg', color: '#0e7490', icon: 'M4 4h16v16H4zM8 16l8-8M12 8h4v4M12 16H8v-4' },
  { id: 'scan', name: 'Scan to PDF or JPG', blurb: 'Use your camera', keywords: 'camera document photo capture', color: '#b02a75', icon: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16' },
  { id: 'edit', name: 'Edit PDF', blurb: 'Write, draw, sign and rearrange', keywords: 'annotate text highlight signature rotate delete reorder', color: '#a16207', icon: 'M4 20l1-4.500L16 4.500l3.5 3.500L8.5 19zM13.5 7l3.5 3.5' },
  { id: 'unlock', name: 'Unlock PDF', blurb: 'Remove a password you know', keywords: 'password security restriction', color: '#475569', icon: 'M6 11h12v9H6zM8.5 11V7.500A3.5 3.5 0 0 1 15 5.700M12 15v2' },
  { id: 'office-to-pdf', name: 'Word or PowerPoint to PDF', blurb: 'Convert Office files', keywords: 'doc docx ppt pptx office slides', color: '#1d4fc4', icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h4' },
  { id: 'pdf-to-office', name: 'PDF to Word or PowerPoint', blurb: 'Best-effort conversion', keywords: 'doc docx ppt pptx office slides', color: '#be4313', icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 15l3-3 3 3M12 12v6' },
];

export const matches = (tool: Tool, query: string) => {
  const text = `${tool.name} ${tool.blurb} ${tool.keywords}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};
