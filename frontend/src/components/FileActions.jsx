// View, and download — for any file a person is shown.
//
// Looking at a document and keeping a copy of it are different jobs. A parent reads the homework
// sheet on their phone; the office wants the PDF on disk to print. Every screen used to offer one
// or the other and never both, so a file you could open was one you could not keep, and a file you
// could download was one you had to download before you could see what it was.
import React from 'react';
import { Download, Eye } from 'lucide-react';
import { downloadProxiedFile, fileNameOf, openProxiedFile } from '../utils/fileProxy';
import { useLang } from '../i18n/LanguageContext';

export default function FileActions({ url, name, label, className = '', size = 'md' }) {
  const { t } = useLang();
  if (!url) return null;
  const file = name || fileNameOf(url);
  const pad = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs';
  const icon = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const btn = `inline-flex items-center gap-1.5 rounded-lg border border-[#e3e7e7] bg-white font-bold text-[#2a5cac] transition hover:bg-[#2a5cac]/5 ${pad}`;
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      {label && <span className="text-xs text-[#5b6b7b]">{label}</span>}
      <button type="button" className={btn} onClick={() => openProxiedFile(url)} title={`${t('View')} ${file}`}>
        <Eye className={icon} /> {t('View')}
      </button>
      <button type="button" className={btn} onClick={() => downloadProxiedFile(url, file)} title={`${t('Download')} ${file}`}>
        <Download className={icon} /> {t('Download')}
      </button>
    </span>
  );
}
