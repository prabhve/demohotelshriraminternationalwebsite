import { Phone } from 'lucide-react';
import { HOTEL_CONFIG } from '../../config/hotel';

interface DirectCallStripProps {
  prompt: string;
}

export function DirectCallStrip({ prompt }: DirectCallStripProps) {
  return (
    <div className="pt-3 border-t border-[#202D29]/10 space-y-2.5">
      <p className="text-xs font-medium text-[#6F7D70]">{prompt}</p>
      <div className="grid grid-cols-1 min-[415px]:grid-cols-2 gap-2.5">
        <a
          href={HOTEL_CONFIG.contact.mobileHref}
          className="flex items-center justify-between min-[415px]:justify-start gap-2.5 px-3.5 py-2.5 min-h-[46px] bg-[#F2EEE5]/75 border border-[#202D29]/12 hover:border-[#A88A5C] hover:bg-[#F2EEE5] transition-colors group"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Phone className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
            <span className="text-[11px] uppercase tracking-[0.07em] text-[#6F7D70] min-[415px]:hidden">
              Mobile
            </span>
          </span>
          <span className="min-w-0 leading-tight text-right min-[415px]:text-left">
            <span className="hidden min-[415px]:block text-[10px] uppercase tracking-[0.08em] text-[#6F7D70] whitespace-nowrap">
              Mobile
            </span>
            <span className="block text-[13px] font-medium text-[#202D29] group-hover:text-[#8C7046] tabular-nums whitespace-nowrap min-[415px]:mt-0.5">
              {HOTEL_CONFIG.contact.mobileDisplay}
            </span>
          </span>
        </a>

        <a
          href={HOTEL_CONFIG.contact.landlineHref}
          className="flex items-center justify-between min-[415px]:justify-start gap-2.5 px-3.5 py-2.5 min-h-[46px] bg-[#F2EEE5]/75 border border-[#202D29]/12 hover:border-[#A88A5C] hover:bg-[#F2EEE5] transition-colors group"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Phone className="w-3.5 h-3.5 text-[#A88A5C] shrink-0" />
            <span className="text-[11px] uppercase tracking-[0.07em] text-[#6F7D70] min-[415px]:hidden">
              Landline
            </span>
          </span>
          <span className="min-w-0 leading-tight text-right min-[415px]:text-left">
            <span className="hidden min-[415px]:block text-[10px] uppercase tracking-[0.08em] text-[#6F7D70] whitespace-nowrap">
              Landline
            </span>
            <span className="block text-[13px] font-medium text-[#202D29] group-hover:text-[#8C7046] tabular-nums whitespace-nowrap min-[415px]:mt-0.5">
              {HOTEL_CONFIG.contact.landlineDisplay}
            </span>
          </span>
        </a>
      </div>
    </div>
  );
}
