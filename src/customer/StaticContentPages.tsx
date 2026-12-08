import React, { useEffect, useState } from 'react';
import { MapPin, Phone, Instagram, FileText, X } from 'lucide-react';
import type { PublicBusiness } from './types';
import { SafeImage } from '../components/ui';

const GALLERY_IMAGES = [
  { src: '/assets/images/hero/hero-1.webp', caption: 'Seven Eleven Café & Chinese Kitchen' },
  { src: '/assets/images/hero/hero-2.webp', caption: 'Wok-Tossed Chinese Specialties' },
  { src: '/assets/images/hero/hero-3.webp', caption: 'Signature Beverages & Cold Coffee' },
  { src: '/assets/images/hero/hero-4.webp', caption: 'Fresh Café Snacks & Combos' },
  { src: '/assets/images/hero/hero-5.webp', caption: 'Baner Dining Atmosphere' },
  { src: '/assets/images/food/biryani.webp', caption: 'Aromatic Dum Biryani' },
  { src: '/assets/images/food/veg-rice-noodles.webp', caption: 'Veg Rice & Hakka Noodles' },
  { src: '/assets/images/food/cold-coffee.webp', caption: 'Classic Cold Coffee' },
  { src: '/assets/images/food/maggies-burgers.webp', caption: 'Maggi & Crisp Café Burgers' },
  { src: '/assets/images/food/starters-soup.webp', caption: 'Chinese Starters & Hot Soups' },
  { src: '/assets/images/food/sandwiches.webp', caption: 'Grilled Café Sandwiches' },
  { src: '/assets/images/food/shakes.webp', caption: 'Thick Shakes & Beverages' },
];

export function AboutPage({ business }: { business: PublicBusiness | null }) {
  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">Our Story</p>
          <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A] mt-1">
            {business?.fullName || 'Seven Eleven Café & Chinese'}
          </h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-7">
        <div className="aspect-[16/8] rounded-2xl overflow-hidden bg-[#321508] border border-[#E7CEB5]">
          <SafeImage
            src="/assets/images/hero/hero-1.webp"
            alt="Seven Eleven Café & Chinese Baner"
            loading="eager"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="cafe-card rounded-2xl p-6 sm:p-8 space-y-4 text-sm sm:text-base text-[#321508]/90 leading-relaxed">
          <p>
            Located in the heart of Baner, Pune, Seven Eleven Café &amp; Chinese brings together everyday café warmth and vibrant Indo-Chinese cooking under one roof.
          </p>
          <p>
            From morning tea, filter coffee, and freshly prepared poha to wok-tossed noodles, crisp starters, aromatic biryani, and everyday value combos, every dish is made fresh to order using clear menu pricing across all 22 categories.
          </p>
          <p>
            Guests can dine comfortably at our tables using QR table ordering or place quick Takeaway orders directly from our digital menu and settle conveniently at the counter.
          </p>
        </div>
      </div>
    </div>
  );
}

export function GalleryPage() {
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">Visual Showcase</p>
          <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A] mt-1">
            Food &amp; Café Gallery
          </h1>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {GALLERY_IMAGES.map((img) => (
          <button
            key={img.src}
            type="button"
            onClick={() => setLightbox(img)}
            className="group cafe-card rounded-2xl overflow-hidden text-left cursor-pointer hover:border-[#A65B26] transition-colors"
          >
            <div className="aspect-[4/3] bg-[#F5DCC0] overflow-hidden">
              <SafeImage
                src={img.src}
                alt={img.caption}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="px-4 py-3 text-sm font-semibold text-[#321508]">{img.caption}</div>
          </button>
        ))}
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.caption}
          className="fixed inset-0 z-50 bg-[#321508]/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-w-4xl w-full bg-[#321508] rounded-2xl overflow-hidden border border-[#D99A58]/40 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 text-[#FFF5E9]">
              <span className="text-sm font-bold text-[#F2C98A]">{lightbox.caption}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close image preview"
                className="p-1.5 hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SafeImage
              src={lightbox.src}
              alt={lightbox.caption}
              loading="eager"
              className="w-full max-h-[75vh] object-contain bg-[#240E05]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function ContactPage({ business }: { business: PublicBusiness | null }) {
  const whatsappClean = (business?.whatsapp || '919322783432').replace(/[^0-9]/g, '');
  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D99A58]">Locate Us</p>
          <h1 className="font-display italic font-bold text-3xl sm:text-4xl text-[#F2C98A] mt-1">
            Contact &amp; Baner Location
          </h1>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="cafe-card rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-display font-bold text-lg text-[#652900] flex items-center gap-2">
              <MapPin className="h-5 w-5" aria-hidden="true" />
              <span>Address</span>
            </h2>
            <p className="text-sm text-[#321508] mt-2 leading-relaxed">
              {business?.address ||
                'Shop no. 04, Srushti Apartment, Opp. Baner Police Station, Near Ganraj Mangal Karyalaya, Baner, Pune 411045'}
            </p>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#652900] flex items-center gap-2">
              <Phone className="h-5 w-5" aria-hidden="true" />
              <span>Phone &amp; WhatsApp</span>
            </h2>
            <p className="text-sm text-[#321508] mt-2">
              <a href={`tel:${business?.phone || '+919322783432'}`} className="font-bold hover:underline">
                {business?.phone || '+91 9322783432'}
              </a>
            </p>
            <a
              href={`https://wa.me/${whatsappClean}`}
              target="_blank"
              rel="noreferrer"
              className="inline-block mt-3 px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-xs font-semibold hover:bg-[#14532D]"
            >
              Message on WhatsApp
            </a>
          </div>

          <div>
            <h2 className="font-display font-bold text-lg text-[#652900] flex items-center gap-2">
              <Instagram className="h-5 w-5" aria-hidden="true" />
              <span>Instagram</span>
            </h2>
            <a
              href={`https://www.instagram.com/${(business?.instagram || '@sevenelevencafeandchinese').replace(/^@/, '')}/`}
              target="_blank"
              rel="noreferrer"
              className="inline-block mt-1 text-sm font-semibold text-[#652900] hover:underline"
            >
              {business?.instagram || '@sevenelevencafeandchinese'}
            </a>
          </div>
        </div>

        <div className="cafe-card rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start gap-4">
            <SafeImage
              src="/assets/qr/digital-menu-qr.png"
              alt="Digital Menu QR"
              className="h-28 w-28 object-contain border border-[#E7CEB5] bg-[#FFFFFF] rounded-xl p-1.5 shrink-0"
            />
            <div>
              <h2 className="font-display font-bold text-lg text-[#321508]">Digital Menu &amp; PDF</h2>
              <p className="text-xs text-[#795548] mt-1 leading-relaxed">
                Scan the QR code to open the live menu on any smartphone or download the official printed PDF menu.
              </p>
              <a
                href="/assets/documents/cafe-menu.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 mt-3 text-xs font-semibold text-[#652900] hover:underline"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Download cafe-menu.pdf</span>
              </a>
            </div>
          </div>

          <a
            href={
              business?.mapsSearch ||
              'https://www.google.com/maps/search/?api=1&query=Seven+Eleven+Cafe+Chinese+Baner+Pune+411045'
            }
            target="_blank"
            rel="noreferrer"
            className="w-full text-center py-3 rounded-xl bg-[#652900] text-[#FFFFFF] text-sm font-semibold hover:bg-[#4E1F00]"
          >
            Open Location in Google Maps
          </a>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage({ business }: { business: PublicBusiness | null }) {
  return (
    <div className="bg-[#FFF5E9] min-h-screen pb-24 lg:pb-14">
      <div className="espresso-chrome text-[#FFF5E9] border-b border-[#D99A58]/25">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <h1 className="font-display italic font-bold text-3xl text-[#F2C98A]">Privacy Policy</h1>
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8">
        <div className="cafe-card rounded-2xl p-6 sm:p-8 space-y-4 text-sm text-[#321508]/90 leading-relaxed">
          <p>
            <strong>{business?.fullName || 'Seven Eleven Café & Chinese'}</strong> collects only the customer details required to prepare and fulfill your Dine-In, Takeaway, or Delivery orders (such as your name, mobile number, selected dining table, or delivery address).
          </p>
          <p>
            We do not collect or store credit/debit card details or process online payment gateway transactions on this website. All order settlements happen offline at our billing/pickup counter or via Cash on Delivery.
          </p>
          <p>
            Order tracking tokens are randomly generated and scoped strictly to a single order without exposing other guests&apos; personal information. For data inquiries, please contact us at{' '}
            <strong>{business?.phone || '+91 9322783432'}</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
