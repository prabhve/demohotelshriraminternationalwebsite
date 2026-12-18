import { Link } from 'react-router-dom';
import { Image as ImageIcon, Upload } from 'lucide-react';
import type { GalleryAssetRecord } from '../../../types/admin';

interface MediaPickerFieldProps {
  label: string;
  value: string;
  onChange: (nextSrc: string) => void;
  assets: GalleryAssetRecord[];
  allowVideo?: boolean;
  emptyOptionLabel?: string;
  placeholder?: string;
}

export function MediaPickerField({
  label,
  value,
  onChange,
  assets,
  allowVideo = false,
  emptyOptionLabel = 'Use default built-in property image',
  placeholder = '/assets/hotel/... or https://...',
}: MediaPickerFieldProps) {
  const filteredAssets = allowVideo
    ? assets
    : assets.filter((a) => a.mediaType !== 'video');

  const isSelectedInLibrary = filteredAssets.some((a) => a.src === value);
  const selectedAsset = assets.find((a) => a.src === value);
  const isVideo =
    selectedAsset?.mediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(value);

  return (
    <div className="space-y-2 p-3 bg-[#FCFAF6] border border-[#202D29]/12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-medium text-[#202D29] text-xs flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-[#8C7046]" />
          <span>{label}</span>
        </label>
        <Link
          to="/admin/media"
          className="text-[11px] text-[#8C7046] hover:text-[#202D29] inline-flex items-center gap-1"
        >
          <Upload className="w-3 h-3" />
          <span>Upload Local Media</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <select
          value={isSelectedInLibrary ? value : '__custom__'}
          onChange={(e) => {
            if (e.target.value !== '__custom__') {
              onChange(e.target.value);
            }
          }}
          className="h-9 px-2.5 bg-white border border-[#202D29]/20 text-xs"
        >
          <option value="">{emptyOptionLabel}</option>
          {filteredAssets.map((asset) => (
            <option key={asset.id} value={asset.src}>
              [{asset.mediaType === 'video' ? 'VIDEO' : 'PHOTO'}] {asset.title}
            </option>
          ))}
          {!isSelectedInLibrary && value && (
            <option value="__custom__">Custom URL ({value.slice(0, 32)}...)</option>
          )}
        </select>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono text-[11px]"
        />
      </div>

      {value && (
        <div className="flex items-center gap-3 pt-1">
          {isVideo ? (
            <video
              src={value}
              muted
              playsInline
              className="w-24 h-14 object-cover border border-[#202D29]/15 bg-black"
            />
          ) : (
            <img
              src={value}
              alt={selectedAsset?.alt || label}
              className="w-24 h-14 object-cover border border-[#202D29]/15 bg-white"
            />
          )}
          <div className="min-w-0 text-[11px] text-[#525852]">
            <p className="font-medium text-[#202D29] truncate">
              {selectedAsset?.title || 'Custom Media Source'}
            </p>
            <p className="font-mono truncate opacity-75">{value}</p>
          </div>
        </div>
      )}
    </div>
  );
}
