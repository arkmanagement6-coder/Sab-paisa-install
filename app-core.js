// Global State and Core Logic for IKKO Digital E-commerce Store (INR + SabPaisa Gateway)

// Meta Pixel Initialization & Tracking Logic
(function() {
    const pixelId = '2470256633804398';

    // Initialize standard Meta Pixel tracking snippet (skip if already initialized in page <head>)
    if (!window._ikkoPixelInitialized) {
        !function(f,b,e,v,n,t,s)
        {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
        n.callMethod.apply(n,arguments):n.queue.push(arguments)};
        if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
        n.queue=[];t=b.createElement(e);t.async=!0;
        t.src=v;s=b.getElementsByTagName(e)[0];
        s.parentNode.insertBefore(t,s)}(window, document,'script',
        'https://connect.facebook.net/en_US/fbevents.js');

        fbq('init', pixelId);
        fbq('track', 'PageView');
        window._ikkoPixelInitialized = true;
    }

    const runTracking = () => {
        const path = window.location.pathname.toLowerCase();
        if (path.includes('admin.html') || path.includes('live-admin.html')) return;

        // Track Product Page (ViewContent)
        if (path.includes('product.html') || path.endsWith('/product') || path.includes('/product?')) {
            const urlParams = new URLSearchParams(window.location.search);
            const productId = urlParams.get('id');
            const prods = JSON.parse(localStorage.getItem('ikko_products')) || (typeof INITIAL_PRODUCTS !== 'undefined' ? INITIAL_PRODUCTS : []);
            let prod = prods.find(p => String(p.id) === String(productId));
            if (!prod && prods.length > 0) prod = prods[0];
            if (prod && typeof fbq === 'function') {
                let priceVal = 999;
                if (prod.price) {
                    const cleaned = String(prod.price).replace(/[^\d.]/g, '');
                    const parsed = parseFloat(cleaned);
                    if (!isNaN(parsed)) priceVal = parsed;
                }
                fbq('track', 'ViewContent', {
                    content_ids: [String(prod.id)],
                    content_name: prod.title,
                    content_type: 'product',
                    value: priceVal,
                    currency: 'INR'
                });
            }
        }
    };

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', runTracking);
    } else {
        setTimeout(runTracking, 0);
    }
})();

// Expose global helper to track purchase event dynamically on demand (Client Pixel + Server CAPI)
window.trackPurchaseEvent = function(order) {
    if (!order || !order.id) return;

    window.firedPurchaseOrderIds = window.firedPurchaseOrderIds || {};
    window.firedPixels = window.firedPixels || {};
    if (window.firedPurchaseOrderIds[order.id] || sessionStorage.getItem('pixel_fired_' + order.id) === 'true') {
        window.pixelStatus = window.pixelStatus || {};
        window.pixelStatus.orderId = order.id;
        window.pixelStatus.fbqExists = (typeof fbq === 'function');
        window.pixelStatus.fired = 'SKIPPED (Already Fired)';
        console.log(`[Meta Pixel Deduplication] Order ${order.id} purchase event was already sent in this session.`);
        return;
    }
    window.firedPurchaseOrderIds[order.id] = true;

    window.pixelStatus = window.pixelStatus || {};
    window.pixelStatus.orderId = order.id;
    window.pixelStatus.fbqExists = (typeof fbq === 'function');

    const rawAmount = order.payableNow || order.total || 999;
    let totalVal = 999;
    const cleaned = String(rawAmount).replace(/[^\d.]/g, '');
    const parsed = parseFloat(cleaned);
    if (!isNaN(parsed) && parsed > 0) totalVal = parsed;

    const eventId = `order_${order.id}`;

    // 1. Client-Side Browser Meta Pixel Fire (fbq)
    if (typeof fbq === 'function') {
        try {
            console.log(`[Meta Pixel Client] Firing Purchase event for order ${order.id} (Value: ₹${totalVal})`);
            fbq('track', 'Purchase', {
                value: totalVal,
                currency: 'INR',
                content_type: 'product',
                content_ids: (order.items || []).map(item => String(item.id))
            }, { eventID: eventId });
            window.pixelStatus.fired = 'SUCCESS';
            window.pixelStatus.value = totalVal;
        } catch (e) {
            window.pixelStatus.fired = 'FAILED: ' + e.message;
            console.error('[Meta Pixel Client] fbq track Purchase error:', e);
        }
    } else {
        console.warn('[Meta Pixel Client] fbq function not found on window.');
    }

    // 2. Server-Side Meta Conversions API (CAPI) Fire
    try {
        const cust = order.customer || {};
        fetch('/api/track-purchase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                orderId: order.id,
                amount: totalVal,
                customerName: cust.name || 'Valued Customer',
                customerPhone: cust.phone || '',
                customerEmail: cust.email || `${cust.phone || 'customer'}@arkdigital.store`,
                items: order.items || [],
                userAgent: navigator.userAgent
            })
        }).then(res => res.json())
          .then(data => console.log('[Meta CAPI Server Response]', data))
          .catch(err => console.error('[Meta CAPI Server Error]', err));
    } catch (err) {
        console.error('[Meta CAPI Call Failed]', err);
    }

    window.firedPixels[order.id] = true;
    sessionStorage.setItem('pixel_fired_' + order.id, 'true');

    order.pixelFired = true;
    const orders = JSON.parse(localStorage.getItem('ikko_orders')) || [];
    const idx = orders.findIndex(o => o.id === order.id);
    if (idx !== -1) {
        orders[idx] = order;
        localStorage.setItem('ikko_orders', JSON.stringify(orders));
    }

    initFirebase().then(db => {
        if (db) {
            db.collection('orders').doc(order.id).update({ pixelFired: true })
              .catch(() => {
                  db.collection('orders').doc(order.id).set({ pixelFired: true }, { merge: true }).catch(() => {});
              });
        }
    }).catch(() => {});
};

const INITIAL_PRODUCTS = [
  {
    "id": "8270415000010",
    "descriptionImages": [
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko1.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko_2.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko_3.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko_4.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko_11.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko_22.webp"
    ],
    "price": "₹999.00",
    "category": "smart-phone",
    "url": "/products/mindone-pro-card-sized-ai-smartphone-copy",
    "images": [
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-pro-black1_800x800.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-pro-white_2_800x800.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-pro-black2_800x800.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-pro-white_back-1_800x800.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/MindOnepro__flipcameraslide2___iKKO_869x695.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-flip-camera_800x800.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-in-hands_800x800.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mind-one-ai-phone-card-sized-2000-01-1_869x869.webp",
      "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mind-one-ai-phone-card-sized-2000-04_869x869.webp"
    ],
    "image": "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-pro-black1_800x800.webp",
    "title": "MindOne Pro Card-Sized AI Smartphone",
    "badge": "",
    "description": "This pocket-sized powerhouse packs a punch with its brilliant AMOLED display and a clever 180° rotating 50MP Sony camera. Navigating your world is a breeze thanks to the seamless blend of Android 15 and the specialized iKKO AI OS. Stay connected anywhere with built-in global internet that keeps your favorite AI tools at your fingertips. It’s the tiny tech companion that proves great things really do come in small, card-sized packages.\n\n<strong>Processor</strong>\n\n<ul>\n  <li>MediaTek MT8781\nOcta-core CPU (2× Cortex-A76 @ 2.2GHz + 6× Cortex-A55 @ 2.0GHz)\nMemory\n</li>\n</ul>\n<ul>\n  <li>8GB RAM\n256GB internal storage\nOperating System</li>\n</ul>\n\n<ul>\n  <li>Android 15\niKKO AI OS\nProcessor\n</li>\n</ul>\n\n<ul>\n  <li>MediaTek MT8781\nOcta-core CPU (2× Cortex-A76 @ 2.2GHz + 6× Cortex-A55 @ 2.0GHz)\nMemory</li>\n</ul>\n\n<ul>\n  <li>8GB RAM\n256GB internal storage\nOperating System\n</li>\n</ul>\n\n<ul>\n  <li>Android 15\nDisplay</li>\n</ul>\n\n<ul>\n  <li>AMOLED\n1240 × 1080 resolution\n90Hz refresh rate\n16.7 million colors\nDC Dimming\nSapphire Glass (9H hardness) on Pro model\nCamera\n</li>\n</ul>\n\n<ul>\n  <li>50MP Sony sensor (1/1.56\")\nf/1.88 aperture, OIS, LED flash\nH.265 video, 1440p @ 30fps\nSupports 180° flip angle</li>\n</ul>\n\n<table class=\"specs-table\" style=\"width:100%; border-collapse:collapse; margin: 15px 0;\">\n  <tbody>\n    <tr>\n      <td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Operating System</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">Android 15 + iKKO AI OS</td></tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Camera</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">50MP 180° rotating Sony camera</td></tr>\n<tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Display Type</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">AMOLED Display</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Connectivity</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">Built-in Global Internet</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Form Factor</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">Card-Sized Compact Design</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Material</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">Glass and Metal Alloy (estimated: true)</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Dimensions</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">3.4 x 2.1 x 0.4 inches (estimated: true)</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Weight</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">2.2 lbs</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Warranty</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">1-year manufacturer warranty</td>\n</tr><tr>\n<td style=\"border:1px solid #cbd5e1; padding:8px; font-weight:bold;\">Special Feature</td>\n      <td style=\"border:1px solid #cbd5e1; padding:8px;\">AI tool integration</td>\n    </tr>\n  </tbody>\n</table>\n\n<h2>Yes, it's that compact, Only 8.9mm thin.</h2>\nOnly 8.9mm thin. Just 86×72mm. AMOLED display — protected by Sapphire Glass. We know many of you miss smaller phones, but still want something smart, stylish, and capable. That's why we set out to create one that's both ultra-portable and modern.\n\n<h2>Sapphire Glass Display</h2>\nMindOne (Pro Model) features a full Sapphire Glass screen (9H hardness), tougher than regular tempered glass. We've thickened the glass and added precision curved edges to make it even more resistant to cracks and drops. It won't scratch. It won't crack easily. That means no screen protectors, no worries!\n\n<h2>How Small is MindOne?</h2>\nMindOne never weighs you down. It’s perfect as a second phone or your go-to everyday device: smart, light, and essential.\n\n<h2>Sony 50MP Flip Camera</h2>\nMindOne packs a 50MP Sony 1/1.56” sensor with custom OIS and a bright F1.88 aperture, specs you'd normally see on a rear camera. But this one flips.\n\nUp for selfies\nDown for shots\nLocks at any angle\nProtected by scratch-resistant Sapphire Glass for long-term durability\n\n<h2>Android 15</h2>\nWe support at least 3 major Android upgrades and 5 years of security patches, so your device stays secure and up to date for the long haul.",
    "comparePrice": "₹35,999.00",
    "stockStatus": "in-stock",
    "handle": "mindone-pro-card-sized-ai-smartphone",
    "brand": "IKKO",
    "localFallbackImage": "Image/MindOne%20Pro%20Card-Sized%20AI%20Smartphone/ikko-mindone-pro-black1_800x800.webp"
  },
  {
    "id": "21464267998",
    "title": "Sony PlayStation 5 Slim Digital Console with GTA6 & Accessories Kit",
    "brand": "Sony",
    "handle": "sony-playstation-5-slim-digital-console-with-gta6-accessories-kit",
    "url": "/products/sony-playstation-5-slim-digital-console-with-gta6-accessories-kit",
    "category": "tv-audio",
    "price": "₹8,399.00",
    "comparePrice": "₹1,17,299.00",
    "badge": "",
    "rating": 4.2,
    "reviewsCount": 52,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/Sony-PlaysStation-5-Slim-Digital-Console-with-GTA6-Accessories-Kit_5ffa1ab0-c3ef-4716-b5d8-61184de2856c.67e038f4d776e8ed92a8769f0451e3fe.jpeg",
    "localFallbackImage": "Image/walmart/21464267998/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Sony-PlaysStation-5-Slim-Digital-Console-with-GTA6-Accessories-Kit_5ffa1ab0-c3ef-4716-b5d8-61184de2856c.67e038f4d776e8ed92a8769f0451e3fe.jpeg",
      "https://i5.walmartimages.com/asr/eb769b6b-1531-42b1-94c3-4b0b7b647861.d56f0dd694b3b753374100f3a97a28ec.jpeg",
      "https://i5.walmartimages.com/asr/ee95e31d-fcc4-4db7-b529-a9787722f6ee.cedee5a18b1cb8408e8a68d06de36f06.jpeg",
      "https://i5.walmartimages.com/asr/806c4bd2-30ac-473b-bb05-bce5f94ebe4b.606fd2230caa84989d9fe07cfdf5e85b.jpeg",
      "https://i5.walmartimages.com/asr/e19ca97a-9a60-41a2-9ff5-ae612e21e96c.0dd69dfa2fc2b909ec4caf889cf6c3cf.jpeg"
    ],
    "specs": [
      {
        "name": "Video game platform",
        "value": "PlayStation 5"
      },
      {
        "name": "Brand",
        "value": "Sony"
      },
      {
        "name": "Color",
        "value": "White"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Explore uncharted virtual territories and slay dragons with this sleek Sony PlayStation 5 gaming console allows ultra-fast load times, while 3-D audio output produces crisp acoustics. This Sony PlayStation 5 gaming console supports haptic feedback for effortless communication in multiplayer setups, and adaptive triggers allow immersive gameplay.<br><br>Discover a deeper gaming experience with the innovative new PS5 controller.<br><br>The DualSense wireless controller for PS5 offers immersive haptic feedback, dynamic adaptive triggers and a built-in microphone, all integrated into an iconic design.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>Ultra-Fast SSD Storage: Enjoy incredibly fast loading times and quicker access to games.</li>  <li>Stunning 4K Gaming: Experience detailed graphics and sharp, lifelike visuals on compatible displays.</li>  <li>Up to 120 FPS Gameplay: Enjoy smoother and more responsive gameplay in supported games.</li>  <li>Ray Tracing Technology: Creates realistic lighting, reflections, and shadows for enhanced visuals.</li>  <li>Immersive 3D Audio: Experience realistic sound that makes gaming environments feel more lifelike.</li>  <li>DualSense Wireless Controller: Enjoy innovative controls designed to enhance gaming experiences.</li>  <li>Haptic Feedback: Feel responsive vibrations that bring in-game actions and environments to life.</li>  <li>Adaptive Triggers: Experience variable trigger resistance that simulates different in-game actions.</li>  <li>HDR Technology: Enjoy vibrant colors, improved contrast, and enhanced picture quality on compatible displays.</li>  <li>Extensive Game Library: Access a wide selection of exciting games, including PlayStation exclusives.</li>  <li>Backward Compatibility: Play thousands of supported PS4 games on PS5.</li>  <li>Game Boost: Experience improved performance in select compatible PS4 games.</li>  <li>Online Multiplayer: Connect and play with friends and gamers around the world.</li>  <li>Sleek Modern Design: Features a distinctive, stylish design that complements modern entertainment setups.</li> </ul></div>\n</div>"
  },
  {
    "id": "19717318352",
    "title": "Apple MacBook Neo 13-inch Apple A18 Pro chip with 6‑core CPU and 5‑core GPU, 8GB, 256GB SSD, Magic Keyboard - Indigo",
    "brand": "Apple",
    "handle": "apple-macbook-neo-13-inch-apple-a18-pro-chip-with-6-core-cpu-and-5-core-gpu-8gb-256gb",
    "url": "/products/apple-macbook-neo-13-inch-apple-a18-pro-chip-with-6-core-cpu-and-5-core-gpu-8gb-256gb",
    "category": "computers",
    "price": "₹399.00",
    "comparePrice": "₹59,499.00",
    "badge": "",
    "rating": 4.5,
    "reviewsCount": 4778,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/13-inch-MacBook-Neo-Apple-A18-Pro-chip-with-6-core-CPU-and-5-core-GPU-8GB-256GB-SSD-Indigo_e9401695-df72-40f2-a8e1-52e55781e343.4f6d32560efe780059074aa6dbcdab39.jpeg",
    "localFallbackImage": "Image/walmart/19717318352/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/13-inch-MacBook-Neo-Apple-A18-Pro-chip-with-6-core-CPU-and-5-core-GPU-8GB-256GB-SSD-Indigo_e9401695-df72-40f2-a8e1-52e55781e343.4f6d32560efe780059074aa6dbcdab39.jpeg",
      "https://i5.walmartimages.com/asr/cb6bd3fd-b231-49da-9735-201a168f6b93.f3f688fd402fd9984be9837be96ab207.jpeg",
      "https://i5.walmartimages.com/asr/f8578d6a-943d-48c8-9e73-607d26948519.62333036b2354896b1d8f05d2040b823.jpeg",
      "https://i5.walmartimages.com/asr/aac42cbb-9636-4452-9f38-84615fa84842.06af01d21b3b0adee8e77e85e5d6ede9.jpeg",
      "https://i5.walmartimages.com/asr/5c8d6cd7-9561-4fd0-94e9-3075b136dbbd.14a49f37b3d3d198ab0dd585e4a5591e.jpeg",
      "https://i5.walmartimages.com/asr/8b4a6f84-d532-4914-8df0-9e8d076a8106.ed7436c5636330ec6c8ef31e84b70d1f.jpeg",
      "https://i5.walmartimages.com/asr/d7f92b52-cce7-48ba-9e44-1f08b505d7a0.13c872c9ee76047db2326e031c30d650.jpeg",
      "https://i5.walmartimages.com/asr/2f752b83-88df-47d5-a855-c2bc38af4aab.1b635183eab42f4bec633a2ffff8d44a.jpeg",
      "https://i5.walmartimages.com/asr/32824972-f8de-4a94-9bb5-125dca559e80.a815826670fbc2192d9b16c3501ca817.jpeg",
      "https://i5.walmartimages.com/asr/a60173a2-106a-471f-a649-0c36a5118732.101136b0870fc7482b76d0aa67b92361.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "Apple"
      },
      {
        "name": "Battery life",
        "value": "16 hr"
      },
      {
        "name": "Screen size",
        "value": "13 in"
      },
      {
        "name": "Processor",
        "value": "A18 Pro"
      },
      {
        "name": "Solid state drive capacity",
        "value": "256 GB"
      },
      {
        "name": "RAM memory",
        "value": "8 GB"
      },
      {
        "name": "Display",
        "value": "Retina Display"
      },
      {
        "name": "Resolution",
        "value": "2408 x 1506"
      },
      {
        "name": "Wireless",
        "value": "Wi-Fi 6E"
      },
      {
        "name": "Proc. speed",
        "value": "4 GHz"
      },
      {
        "name": "Color",
        "value": "Blue"
      },
      {
        "name": "Accessories",
        "value": "20W USB-C Power Adapter, USB-C Charge Cable (1.5 m)"
      },
      {
        "name": "OS",
        "value": "Mac OS"
      },
      {
        "name": "Graphic card",
        "value": "Integrated Graphics"
      },
      {
        "name": "Inputs/Outputs",
        "value": "Inputs - USB(2),USB Type-C"
      },
      {
        "name": "Built-in camera information",
        "value": "1080p FaceTime HD camera"
      },
      {
        "name": "Refresh rate",
        "value": "60 Hz"
      },
      {
        "name": "Core count",
        "value": "6"
      },
      {
        "name": "RAM memory",
        "value": "LPDDR5"
      },
      {
        "name": "HD capacity",
        "value": "256 GB"
      },
      {
        "name": "Weight",
        "value": "2.7 lb"
      },
      {
        "name": "Material",
        "value": "Aluminum"
      },
      {
        "name": "Touchscreen",
        "value": "N"
      },
      {
        "name": "Included software",
        "value": "macOS Tahoe"
      },
      {
        "name": "Proc. brand",
        "value": "Apple"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Ready for whatever your day brings, MacBook Neo flies through everyday tasks and apps. Choose from four stunning colors in a durable aluminum design. With a brilliant 13-inch Liquid Retina display, the A18 Pro chip built for AI and Apple Intelligence, and up to 16 hours of battery life, it’s an amazing Mac at a surprising price.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>Pay as low as $17/mo with a OnePay Later trade up plan. This estimate is based on a $699 purchase at 13.99% APR /36 months if you trade in your device (otherwise a $209.70 final payment). Subject to approval. Issued by Klarna's partner banks.</li>  <li><strong>AN AMAZING MAC AT A SURPRISING PRICE </strong>— With an incredibly portable and durable aluminum design, up to 16 hours of battery life,¹ and the A18 Pro chip, MacBook Neo is ready to go wherever school takes you.</li>  <li><strong>FOUR STUNNING COLORS. ONE DURABLE DESIGN</strong> — Choose from four beautiful colors — Silver, Blush, Citrus, or Indigo — each with a color-coordinated keyboard. And MacBook Neo is made with a durable recycled aluminum enclosure that helps it reach 60 percent recycled content by weight — the most ever in any Apple product.²</li>  <li><strong>FLY THROUGH EVERYDAY ASSIGNMENTS </strong>— Whether you're cramming for finals, using Apple Intelligence³ to summarize class notes, creating presentations, or even playing the latest Apple Arcade game,⁴ MacBook Neo delivers the performance and AI capabilities you need to get things done.</li>  <li><strong>UP TO 16 HOURS OF BATTERY LIFE¹ </strong>— MacBook Neo delivers all day battery life, so you can power through from early morning classes to late night study sessions without worrying about plugging in.</li>  <li><strong>A VIBRANT 13-INCH DISPLAY⁵ </strong>— The gorgeous Liquid Retina display on MacBook Neo supports 1 billion colors, so photos and videos pop and text is crisp for easy reading.</li>  <li><strong>A FEAST FOR YOUR SENSES </strong>— MacBook Neo comes with a 1080p FaceTime⁶ HD camera, a dual-mic array so your voice sounds focused and clear, and two side-firing speakers to deliver immersive sound. Perfect for video calls with classmates, presenting projects, or streaming your favorite shows.</li>  <li><strong>BUILT FOR AI</strong> — The AI apps and tools that help you tackle everyday assignments run seamlessly on MacBook Neo. And Apple Intelligence helps you write, express yourself, and get things done effortlessly with groundbreaking privacy protections at every step.</li>  <li><strong>MACOS RUNS APPS FAST </strong>— All your go-to apps run lightning fast in macOS, including built-in apps like FaceTime and Message.⁷</li>  <li><strong>MAC AND IPHONE. EVEN BETTER TOGETHER</strong> — Mac and iPhone are amazing on their own. And they're even more amazing when used together. See and control what's on your iPhone right from your Mac.⁷ Start an email on one device and finish it on the other. Snap a photo on your iPhone and see it appear on your Mac. Or make a call without ever reaching for your iPhone.⁸</li>  <li><strong>PRIVACY AND SECURITY </strong>— MacBook Neo has built-in advanced security protections so you and your data stay safe and protected. FileVault automatically encrypts your files so others can't access them. Find My helps you locate your lost or stolen Mac. And the MacBook Neo model with Touch ID uses your fingerprint to unlock your Mac, authorize payments, and sign in to apps and sites. Plus, every Mac comes with robust antivirus protection and free, automatic security updates to keep your Mac running smoothly and securely.</li> </ul></div>\n</div>"
  },
  {
    "id": "21244921882",
    "title": "Apple iPad Mini A20 Pro Wi‑Fi 128GB with Standard glass - Starlight",
    "brand": "Apple",
    "handle": "apple-ipad-mini-a20-pro-wi-fi-128gb-with-standard-glass-starlight",
    "url": "/products/apple-ipad-mini-a20-pro-wi-fi-128gb-with-standard-glass-starlight",
    "category": "computers",
    "price": "₹3,999.00",
    "comparePrice": "₹58,299.00",
    "badge": "",
    "rating": 4.4,
    "reviewsCount": 137,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/iPad-nbsp-mini-Wi-Fi-128GB-with-standard-glass-Starlight_eb34cb0f-dcd2-4cfc-8630-eb3765de2053.bfd0d7e830294e0cc1b8b993606bc73f.jpeg",
    "localFallbackImage": "Image/walmart/21244921882/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/iPad-nbsp-mini-Wi-Fi-128GB-with-standard-glass-Starlight_eb34cb0f-dcd2-4cfc-8630-eb3765de2053.bfd0d7e830294e0cc1b8b993606bc73f.jpeg",
      "https://i5.walmartimages.com/asr/f7f91d5e-fea9-4c51-9629-75f5d4dca463.1d605ebc2d0659eb9565d5d2af9983fe.jpeg",
      "https://i5.walmartimages.com/asr/d94d8051-750b-4c8a-802a-a67458fd909f.0e7e5cd6c0674932bd9eaa7727d46a6b.jpeg",
      "https://i5.walmartimages.com/asr/b5bf51a3-d910-4937-b70f-98cff11ee047.2a4a48fa264d42b8874a99c7afca3504.jpeg",
      "https://i5.walmartimages.com/asr/0cb326a8-04e3-4fb4-a586-65ab97746c8f.3013a2f9d6d5cf4ce306fe261e631649.jpeg",
      "https://i5.walmartimages.com/asr/936e851a-bd0c-40c2-af20-b8df2be26ee9.9eb57b7e83290eb063aee2a4e1d6891a.jpeg",
      "https://i5.walmartimages.com/asr/989a44f8-20fb-41d8-95f6-97ce3dd93841.1cc01eb7a070f80f5c96ad1e3b963f96.jpeg",
      "https://i5.walmartimages.com/asr/a56315a2-99d8-4c86-a363-305874d64232.66b4e49fbd8dacc3dc686c06c8f2a270.jpeg",
      "https://i5.walmartimages.com/asr/0df3776a-5212-4513-b80f-83a1f71481c5.da181b42e1e56a0a351c037f06528434.jpeg",
      "https://i5.walmartimages.com/asr/90db0a47-9d70-4f7f-9a76-a7a7c8a4fed5.07acd903a25caff68922906a2b0bfee0.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "Apple"
      },
      {
        "name": "Model name",
        "value": "iPad Mini A20 Pro"
      },
      {
        "name": "Data storage",
        "value": "128 GB"
      },
      {
        "name": "Screen size",
        "value": "8.5 in"
      },
      {
        "name": "Display",
        "value": "OLED"
      },
      {
        "name": "Native resolution",
        "value": "2316-by-1512 resolution at 326 ppi"
      },
      {
        "name": "Ram memory",
        "value": "8 GB"
      },
      {
        "name": "Processor",
        "value": "A20 Pro"
      },
      {
        "name": "Proc. speed",
        "value": "4.93 GHz"
      },
      {
        "name": "OS",
        "value": "iPadOS"
      },
      {
        "name": "Accessories included",
        "value": "Apple Pencil Pro, Apple Pencil (USB-C), Smart Folio Cover"
      },
      {
        "name": "Front cam mpx",
        "value": "12.0 MP"
      },
      {
        "name": "Virtual assistant",
        "value": "Siri AI"
      },
      {
        "name": "Wireless",
        "value": "Wi-Fi"
      },
      {
        "name": "Assembled product weight",
        "value": "0.56 lb"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">More than a little awesome. Now with OLED display. Single-handedly awesome. Ultrafast. Ultraportable. Ultraportable. Ultraversatile. Stunningly portable. The full iPad experience in an ultraportable design.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>WHY IPAD MINI—The full iPad experience in an ultraportable design. Featuring Apple Intelligence and Siri AI.² With an 8.5-inch OLED display,¹ ultrafast A20 Pro chip, 12MP front camera with Center Stage, USB-C connectivity, superfast Wi-Fi 7,³ and compatibility with Apple Pencil Pro and Apple Pencil (USB-C). Take notes, mark up documents, and edit photos and videos.</li>  <li>DESIGN—Thin, light, and ultraportable design. Water and dust resistance for even more peace of mind. Resists splashes and spills—and whatever else the day throws at it.⁴</li>  <li>8.5-INCH SUPER RETINA XDR DISPLAY—Get dramatic contrast and precise, vivid colors with advanced OLED display technology.¹ Nano-texture display glass is available in 256GB and 512GB configurations for incredible visibility even in bright settings.</li>  <li>PERFORMANCE AND STORAGE—A20 Pro chip. A huge leap in performance.⁵ A total AI powerhouse. Featuring a fast 16-core Neural Engine, with a Dual 16-core Neural Engine in the 512GB configuration. All-day battery life and fast-charging keeps iPad mini ready for any size task.⁶ Storage starting at 128GB for all your apps, music, movies, and more.</li>  <li>IPADOS—Run pro apps⁷ and get more done with the ease and power of iPadOS 27. Multitask on two or more windows at once with an intuitive and flexible windowing system. Featuring new and expanded child safety features, next-level intelligent photo editing, and more.</li>  <li>APPLE INTELLIGENCE AND SIRI AI—Create, communicate, and get things done effortlessly with Siri AI, your profoundly capable assistant. Siri AI is integrated into your apps, grounded in your context, and private at every step.²</li>  <li>APPLE PENCIL AND SMART FOLIO—Apple Pencil Pro and Apple Pencil (USB-C) enable intuitive and precise control for drawing, note-taking, and creativity. To protect and prop up the iPad mini, use the slim Smart Folio covers. Accessories sold separately.</li>  <li>CONNECTIVITY—Superfast Wi-Fi 7 keeps you connected at home, work, school, or wherever you go with your iPad.³</li>  <li>UNLOCK AND PAY WITH TOUCH ID—Unlock your iPad mini, securely authenticate purchases, sign in to apps, and more with Touch ID.</li>  <li><em><strong>LEGAL</strong></em>-&nbsp;</li>  <li>Accessories sold separately and subject to availability. Compatibility varies by generation. Apps are available on the App Store. Title availability is subject to change. Third-party software sold separately.</li>  <li>¹The display has rounded corners. When measured diagonally as a rectangle, the 8.5-inch iPad mini is 8.5 inches. Actual viewable area is less.</li>  <li>²Apps are available on the App Store. Title availability is subject to change. Apps are available on the App Store. Title availability is subject to change.</li>  <li><a href=\"https://support.apple.com/148587\">support.apple.com/148587</a>.</li>  <li>⁴Wi-Fi 7 available in countries and regions where supported.</li>  <li>⁵iPad mini (A20 Pro) is splash, water, and dust resistant and was tested under controlled laboratory conditions with a rating of IP67 under IEC standard 60529 (maximum depth of 1 meter up to 30 minutes). Splash, water, and dust resistance are not permanent conditions. Resistance might decrease as a result of normal wear. Do not attempt to charge a wet iPad; refer to the user guide for cleaning and drying instructions. Liquid damage not covered under warranty.</li>  <li>⁶Testing conducted by Apple in September 2026 using preproduction iPad mini (A20 Pro) and production iPad mini (A17 Pro) units. CPU performance based on iPad mini (A20 Pro) with 6-core CPU. Tested with Affinity Photo 2 v2.6.4 using the built-in benchmark version 25000. Performance tests are conducted using specific iPad units and reflect the approximate performance of iPad mini.</li>  <li><a href=\"https://apple.com/batteries\">apple.com/batteries</a> for more information.</li>  <li>⁸Available space is less and varies due to many factors. Storage capacity subject to change based on software version, settings, and iPad model. 1GB = 1 billion bytes; 1TB = 1 trillion bytes. Actual formatted capacity less.</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/aa809e5c-fcf6-4a96-90d4-1225eaf8490f_video_store_merchant.mp4",
        "poster": "https://i5.walmartimages.com/seo/iPad-nbsp-mini-Wi-Fi-128GB-with-standard-glass-Starlight_eb34cb0f-dcd2-4cfc-8630-eb3765de2053.bfd0d7e830294e0cc1b8b993606bc73f.jpeg",
        "title": "New iPad Mini"
      }
    ]
  },
  {
    "id": "20961269689",
    "title": "Apple Watch Series 12 GPS 42mm Black Aluminum Case with Black Sport Band - S/M",
    "brand": "Apple",
    "handle": "apple-watch-series-12-gps-42mm-black-aluminum-case-with-black-sport-band-s-m",
    "url": "/products/apple-watch-series-12-gps-42mm-black-aluminum-case-with-black-sport-band-s-m",
    "category": "computers",
    "price": "₹499.00",
    "comparePrice": "₹33,999.00",
    "badge": "",
    "rating": 4.3,
    "reviewsCount": 2443,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Apple-Watch-Series-12-GPS-42mm-Black-Aluminum-Case-with-Black-Sport-Band-S-M_f4226563-a22d-4742-81d8-957698d932bf.eb3ac7c5f5ad85690fa6e5bb6c5b9e8a.jpeg",
    "localFallbackImage": "Image/walmart/20961269689/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Apple-Watch-Series-12-GPS-42mm-Black-Aluminum-Case-with-Black-Sport-Band-S-M_f4226563-a22d-4742-81d8-957698d932bf.eb3ac7c5f5ad85690fa6e5bb6c5b9e8a.jpeg",
      "https://i5.walmartimages.com/asr/18a24b09-5d3b-4fe0-9390-e8a2f75b69ca.8b24825289bf4f952accd179e653f06c.jpeg",
      "https://i5.walmartimages.com/asr/25f01673-dbe8-459a-87bb-5317bdd7c29b.1a1da26ca0516c012d7f4e226911be7d.jpeg",
      "https://i5.walmartimages.com/asr/e36ec5ed-b623-4514-8dea-4e8c93a4ef39.a0cd9be85db3589ebbafd497460d6193.jpeg",
      "https://i5.walmartimages.com/asr/0e679768-4d73-4609-b8c3-fb59e603c9d1.1be59728151a5e202ddcb89d605ec9d5.jpeg",
      "https://i5.walmartimages.com/asr/a4726472-a2b6-494e-847f-af9179528482.ebca74e4bc192217d613476661a2c9b4.jpeg",
      "https://i5.walmartimages.com/asr/da9758f7-947b-4ad3-86b9-c7d8254a166c.81e2034dfcb0a496dd26d43d6a257292.jpeg",
      "https://i5.walmartimages.com/asr/0397f794-d6c7-4efa-b0c2-342bbbc44dc6.bb6e191cc7ec8a60d62b3a1289ccd2be.jpeg",
      "https://i5.walmartimages.com/asr/9ab7adba-2812-43d6-b83d-b551b882abb6.de733fe70f04240c90aa283bfbfe96a2.jpeg",
      "https://i5.walmartimages.com/asr/3bc2621d-3cf7-4919-b0eb-73d6aa7e802e.f078cc964433459ed743ff1c4b2e13f8.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "Apple"
      },
      {
        "name": "Series",
        "value": "Apple Watch Series 12"
      },
      {
        "name": "Model name",
        "value": "Series 12"
      },
      {
        "name": "Battery life",
        "value": "24 h"
      },
      {
        "name": "Screen size",
        "value": "42 mm"
      },
      {
        "name": "Display",
        "value": "AMOLED"
      },
      {
        "name": "Color",
        "value": "Black"
      },
      {
        "name": "Resists water",
        "value": "Y"
      },
      {
        "name": "Water-resistant depth",
        "value": "50 m"
      },
      {
        "name": "Watch band style",
        "value": "42mm case + Small/Medium Sport Band"
      },
      {
        "name": "Case material",
        "value": "Aluminum"
      },
      {
        "name": "Band material",
        "value": "Silicone"
      },
      {
        "name": "Compatible OS",
        "value": "WatchOS"
      },
      {
        "name": "Mobile OS",
        "value": "iOS"
      },
      {
        "name": "Wireless",
        "value": "Bluetooth"
      },
      {
        "name": "Has touchscreen",
        "value": "Y"
      },
      {
        "name": "Voice-activated",
        "value": "Y"
      },
      {
        "name": "Alert type",
        "value": "Vibration, Audio Signal, Light"
      },
      {
        "name": "Internal memory",
        "value": "1 GB"
      },
      {
        "name": "Cellular service plan",
        "value": "No Plan-Unlocked Device"
      },
      {
        "name": "Accessories included",
        "value": "1m Magnetic Charging Cable"
      },
      {
        "name": "Watch case shape",
        "value": "Square"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Apple Watch Series 12 is a more powerful health and fitness tracker. Better understand your body with the most accurate heart rate sensing in a wearable,¹ with high-frequency HRV readings for insights on stress and recovery, hypertension notifications,⁵ cycle tracking,⁶ and sleep score. Stay motivated with readiness, advanced workout metrics and features like Pacer, Heart Rate Zones, and more. And now every day is more effortless with Siri AI³ and Audio Intelligence.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li><strong>STAY CLOSER TO YOUR HEART HEALTH—</strong>The most accurate heart rate sensing in a wearable,¹ Series 12 now measures HRV as often as every five minutes for insights on stress and recovery, and takes background heart rate readings every five seconds.</li>  <li><strong>A FULL-FEATURED HEALTH TRACKER—</strong>Better understand your body with invaluable health insights. View your overnight health metrics with the Vitals app⁷ and get a daily sleep score, track your menstrual cycle,⁶ and take readings of your blood oxygen.</li>  <li><strong>CHECK YOUR READINESS FOR THE DAY—</strong>Know when to rest or put yourself to the test. The readiness experience can help you determine your capacity to take on the day by analyzing your recent activity, vitals, and sleep.</li>  <li><strong>A POWERFUL FITNESS TRACKER—</strong>With advanced metrics and motivating features like Pacer, Heart Rate Zones, and Workout Buddy powered by Apple Intelligence from your nearby iPhone²—Series 12 helps you stay active, from running to hiking to strength training.</li>  <li><strong>KEEP HELP CLOSE AT HAND—</strong>A smartwatch that puts your safety first. Series 12 can detect a hard fall or severe car crash, automatically help connect you with emergency services, and notify your emergency contacts.⁹</li>  <li><strong>ENJOY ALL-DAY BATTERY LIFE—</strong>With up to 24 hours of normal use so you can do all the things you love for longer.¹⁰ And it only takes 15 minutes to fast-charge for up to 12 hours of normal use.1487</li>  <li><strong>SIRI AI AND AUDIO INTELLIGENCE—</strong>Using just your voice, engage in natural, back-and-forth conversations, brainstorm ideas, and more with Siri AI.³ Audio Intelligence helps catch what you missed and summarize conversations with Live Rewind and Siri Recap.⁴ Siri AI is rolling out in English. Some Audio Intelligence features coming in beta late 2026. Usage limits may apply.</li>  <li><strong>BUILT TO LAST—</strong>Apple Watch Series 12 aluminum cases now have Ceramic Shield 2—which is tougher than any smartwatch glass. Titanium and ceramic cases have a superdurable crack-resistant sapphire crystal display.</li>  <li><strong>STAY CONNECTED—</strong>Series 12 (GPS) works with your iPhone or Wi-Fi to keep you connected. Use your smartwatch to send a text, take a call, listen to music, use Siri, and get notifications.</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/394f8d1d-3770-43cb-b6eb-3530caa2851f_video_store_merchant.mp4",
        "poster": "https://i5.walmartimages.com/seo/Apple-Watch-Series-12-GPS-42mm-Black-Aluminum-Case-with-Black-Sport-Band-S-M_f4226563-a22d-4742-81d8-957698d932bf.eb3ac7c5f5ad85690fa6e5bb6c5b9e8a.jpeg",
        "title": "Apple Watch Series 12"
      }
    ]
  },
  {
    "id": "19983352426",
    "title": "Lenovo V14 G5 14\" FHD Laptop, Intel Core 7 240H, 16GB RAM, 512GB SSD, Windows 11 Home",
    "brand": "Lenovo",
    "handle": "lenovo-v14-g5-14-fhd-laptop-intel-core-7-240h-16gb-ram-512gb-ssd-windows-11-home",
    "url": "/products/lenovo-v14-g5-14-fhd-laptop-intel-core-7-240h-16gb-ram-512gb-ssd-windows-11-home",
    "category": "computers",
    "price": "₹1,999.00",
    "comparePrice": "₹80,749.00",
    "badge": "",
    "rating": 5,
    "reviewsCount": 2,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Lenovo-V14-G5-14-FHD-Laptop-Intel-Core-7-240H-16GB-RAM-512GB-SSD-Windows-11-Home_2f9ea2c8-4d02-4ba6-8313-d181499f3555.f823ed07debde69bcee436be48a65cf2.jpeg",
    "localFallbackImage": "Image/walmart/19983352426/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Lenovo-V14-G5-14-FHD-Laptop-Intel-Core-7-240H-16GB-RAM-512GB-SSD-Windows-11-Home_2f9ea2c8-4d02-4ba6-8313-d181499f3555.f823ed07debde69bcee436be48a65cf2.jpeg",
      "https://i5.walmartimages.com/asr/7360f9c9-656a-432d-bdf5-81a5759b5d7d.8d6cdba1f5ad6e435e31769c30be8032.jpeg",
      "https://i5.walmartimages.com/asr/3292a938-0709-48cd-a0e4-bda60e72a1f8.bd7a74a75ab57164736809c569f5724a.jpeg",
      "https://i5.walmartimages.com/asr/f1d9a66c-4d0a-44d1-9609-815540aa6864.bf6f21e8f0056c2db529ccfbceef1923.jpeg",
      "https://i5.walmartimages.com/asr/909ddc82-47a4-4e84-b696-7181ed5218b4.81dc6f062be2b0652c383016efdddfa5.jpeg",
      "https://i5.walmartimages.com/asr/a19c1472-52b5-4c09-bbad-ddb656304bcb.e0b8745974c21b3d3565dd71e0bcaca1.jpeg",
      "https://i5.walmartimages.com/asr/a666e97e-ea33-4e80-a548-7f5d314aaa39.68a14e16208113dbf5600d69ba708c41.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "Lenovo"
      },
      {
        "name": "Proc. brand",
        "value": "Intel"
      },
      {
        "name": "Processor",
        "value": "Intel Core 7 240H"
      },
      {
        "name": "OS",
        "value": "Windows 11 Home"
      },
      {
        "name": "RAM memory",
        "value": "16 GB"
      },
      {
        "name": "Screen size",
        "value": "14 in"
      },
      {
        "name": "HD type",
        "value": "Solid State"
      },
      {
        "name": "HD capacity",
        "value": "512 GB"
      },
      {
        "name": "Graphic card",
        "value": "Intel Graphics"
      },
      {
        "name": "Battery life",
        "value": "9 h"
      },
      {
        "name": "Laptop type",
        "value": "PC Laptops"
      },
      {
        "name": "Rec. use",
        "value": "Home Office, Business, College, Finance, Music, Podcasting, Programming, School, Stock Trading, Video Conferencing"
      },
      {
        "name": "Resolution",
        "value": "1080p"
      },
      {
        "name": "Resolution",
        "value": "1920 x 1080"
      },
      {
        "name": "Display",
        "value": "LED"
      },
      {
        "name": "Core count",
        "value": "10"
      },
      {
        "name": "Proc. speed",
        "value": "2.5 GHz"
      },
      {
        "name": "Video memory",
        "value": "0 GB"
      },
      {
        "name": "Color",
        "value": "Black"
      },
      {
        "name": "Weight",
        "value": "3.02 lb"
      },
      {
        "name": "Refresh rate",
        "value": "60 Hz"
      },
      {
        "name": "Max RAM",
        "value": "32 GB"
      },
      {
        "name": "RAM memory",
        "value": "DDR5"
      },
      {
        "name": "Material",
        "value": "Polycarbonate plastic"
      },
      {
        "name": "Model name",
        "value": "V14 G5"
      },
      {
        "name": "Data storage",
        "value": "512 GB"
      },
      {
        "name": "Solid state drive capacity",
        "value": "512 GB"
      },
      {
        "name": "Included software",
        "value": "Windows 11 Home"
      },
      {
        "name": "Features",
        "value": "Webcam"
      },
      {
        "name": "Keyboard layout",
        "value": "Qwerty"
      },
      {
        "name": "Touchscreen",
        "value": "N"
      },
      {
        "name": "Wireless",
        "value": "Wi-Fi 6 (802.11ax), Bluetooth"
      },
      {
        "name": "Accessories",
        "value": "65W Power Adapter, Power Cord"
      },
      {
        "name": "Inputs/Outputs",
        "value": "RJ45"
      },
      {
        "name": "Input/output quantity",
        "value": "1"
      },
      {
        "name": "Dimensions",
        "value": "12.76 x 8.47 x 0.70 in"
      },
      {
        "name": "Built-in camera information",
        "value": "Fixed focus, privacy shutter"
      },
      {
        "name": "Edition year",
        "value": "2026"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">The Lenovo V14 G5 laptop is built to handle everyday work, school, and home computing with responsive performance and practical utility. Its 14-inch Full HD (FHD) display delivers clear visuals for documents, web browsing, and streaming video. Powered by an Intel Core 7 240H processor featuring up to a 4.0GHz boost clock and integrated Intel Graphics, this system smoothly manages everyday multitasking. With 16GB DDR5 RAM and two SODIMM slots available for future memory upgrades, the laptop maintains efficient workflow capability as your computing demands expand. A 512GB PCIe SSD provides swift boot times and ample space for critical files, applications, and media. For versatile connectivity, the system offers multiple USB ports including a USB Type-C port, an HDMI output for external monitors, and a Gigabit Ethernet (RJ-45) port for steady wired internet. Everyday durability and privacy are enhanced by a spill-resistant keyboard, an HD webcam equipped with a built-in privacy shutter, and an integrated Kensington lock slot. Pre-installed with Windows 11 Home, this laptop delivers a modern, intuitive computing environment right out of the box.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>14-inch Full HD (FHD) display delivers crisp, detailed imagery for productivity tasks, documents, and media streaming.</li>  <li>Intel Core 7 240H processor with up to a 4.0GHz boost clock and integrated Intel Graphics provides fast, responsive performance for daily multitasking.</li>  <li>16GB DDR5 RAM offers smooth application handling, featuring two SODIMM slots to accommodate future memory upgrades.</li>  <li>512GB PCIe SSD provides fast system boot times, rapid application loading, and generous internal storage.</li>  <li>Comprehensive connectivity includes a USB Type-C port, multiple USB ports, an HDMI output for external displays, and a Gigabit Ethernet (RJ-45) port for wired networking.</li>  <li>Integrated physical security and durability features include a spill-resistant keyboard, an HD webcam with a built-in privacy shutter, and a Kensington lock slot.</li>  <li>Windows 11 Home comes pre-installed to deliver an intuitive interface and enhanced built-in security features.</li> </ul></div>\n</div>"
  },
  {
    "id": "14513322750",
    "title": "TCL 65\" Q Series QLED 4K UHD HDR Smart Google TV with Gemini (New) - Dolby Vision, Dolby Atmos, Motion Rate 240, HDR 10+, Auto Game Mode - 65Q51K",
    "brand": "TCL",
    "handle": "tcl-65-q-series-qled-4k-uhd-hdr-smart-google-tv-with-gemini-new-dolby-vision-dolby-at",
    "url": "/products/tcl-65-q-series-qled-4k-uhd-hdr-smart-google-tv-with-gemini-new-dolby-vision-dolby-at",
    "category": "tv-audio",
    "price": "₹2,999.00",
    "comparePrice": "₹31,299.00",
    "badge": "",
    "rating": 4.4,
    "reviewsCount": 18118,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/TCL-65-Q-Series-QLED-4K-UHD-HDR-Smart-Google-TV-NEW-2025-Dolby-Vision-Dolby-Atmos-Motion-Rate-240-HDR-10-Auto-Game-Mode-65Q51K_27807346-fdd7-4daa-9714-8ab7f9b36162.09fab10f056b8a063ef0417f2b839283.jpeg",
    "localFallbackImage": "Image/walmart/14513322750/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/TCL-65-Q-Series-QLED-4K-UHD-HDR-Smart-Google-TV-NEW-2025-Dolby-Vision-Dolby-Atmos-Motion-Rate-240-HDR-10-Auto-Game-Mode-65Q51K_27807346-fdd7-4daa-9714-8ab7f9b36162.09fab10f056b8a063ef0417f2b839283.jpeg",
      "https://i5.walmartimages.com/asr/1cac08fc-a559-43c2-bcff-04f4480691bc.7c79f786b3bd89fddd7d76f70887c328.jpeg",
      "https://i5.walmartimages.com/asr/fc0de7db-a5ba-418f-93b3-b1bc0df1d22c.46eb08e2fc508390d639dd8340a0b3b2.jpeg",
      "https://i5.walmartimages.com/asr/5e74e423-6a0b-4771-ae08-a8b56b5eb3df.c00986c7822f9f9e51bcfdbefd53dee0.jpeg",
      "https://i5.walmartimages.com/asr/12d930a3-94b7-48ea-833e-48c69ce27d4c.19c7a725f7ab268fc89827fc34f8637d.jpeg",
      "https://i5.walmartimages.com/asr/c8f24b3d-a4a9-4e52-87cd-6ef13f4e1c78.9bd20ddf94b9d54b2f35908cd65b4013.jpeg",
      "https://i5.walmartimages.com/asr/6a4d8ca6-3c9d-45c0-9af9-f7e78fb7b521.bff12152de4746f28632eadb46f4a6d0.jpeg",
      "https://i5.walmartimages.com/asr/58f5668d-4f66-4293-bd3f-dac04e348ffe.4b0d02804039e53bfae7f7e7078ecde0.jpeg",
      "https://i5.walmartimages.com/asr/8e749da1-82d2-4346-bc78-5ebdb1fe5e9f.ac6a15f7cb093cd38c0190ec65f2c18b.jpeg",
      "https://i5.walmartimages.com/asr/53746667-8524-4543-b60a-2757b2b86b38.60d3b646eb959f0a4dc8f3b56e0b0024.jpeg",
      "https://i5.walmartimages.com/asr/42823f5a-3f90-4afe-9e15-890331ecd9e2.b6e687009e05d78024be329cd26710a7.jpeg",
      "https://i5.walmartimages.com/asr/45675278-6362-4553-b7d9-0b991ce8546c.d28c12c58d97bfc88a57682113814e7d.jpeg"
    ],
    "specs": [
      {
        "name": "Screen size",
        "value": "65 in"
      },
      {
        "name": "Resolution",
        "value": "3840 x 2160"
      },
      {
        "name": "Display",
        "value": "QLED"
      },
      {
        "name": "Platform",
        "value": "Google TV"
      },
      {
        "name": "Brand",
        "value": "TCL"
      },
      {
        "name": "High dynamic range format",
        "value": "Dolby Vision"
      },
      {
        "name": "Sound technology",
        "value": "Dolby Atmos"
      },
      {
        "name": "Inputs & outputs",
        "value": "3 HDMI Inputs including one with eARC (4 HDMI on 98)"
      },
      {
        "name": "Refresh rate",
        "value": "60 Hz"
      },
      {
        "name": "Virtual asst.",
        "value": "Google Assistant"
      },
      {
        "name": "Aspect ratio",
        "value": "16:9"
      },
      {
        "name": "Television type",
        "value": "QLED TVs"
      },
      {
        "name": "Wireless technology",
        "value": "Wi-Fi"
      },
      {
        "name": "Model",
        "value": "65Q51K"
      },
      {
        "name": "Accessories included",
        "value": "TV Stands, 4x Stand screws, Power Cable, TV Remote, 2x AAA batteries for remote, Quick Start Guide"
      },
      {
        "name": "Vesa mounting pattern",
        "value": "200 x 200"
      },
      {
        "name": "Assembled product weight",
        "value": "27.12 lb"
      },
      {
        "name": "Depth (without stand)",
        "value": "2.9 in"
      },
      {
        "name": "Depth (with stand)",
        "value": "11.8 in"
      },
      {
        "name": "Height (without stand)",
        "value": "32.8 in"
      },
      {
        "name": "Height (with stand)",
        "value": "34.6 in"
      },
      {
        "name": "Mount type",
        "value": "Freestanding"
      },
      {
        "name": "Estimated annual operating cost",
        "value": "42"
      },
      {
        "name": "Display backlight type",
        "value": "Direct Lit"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Step Up to QLED — Better Color, Better Picture, Better Value. Upgrade from ordinary 4K to extraordinary QLED. The TCL Q51K QLED 4K Smart TV delivers over a billion brilliant colors, striking brightness, and lifelike clarity powered by Quantum Dot technology. From family movie nights to intense gaming sessions, it’s exceptional performance at an exceptional price. TCL Q51K Series Smart TVs combine premium picture technology with outstanding value for endless entertainment. HDR PRO+ with Dolby Vision lets you enjoy enhanced contrast, accurate colors and fine details utilizing all the most advanced HDR formats. Motion Rate 240 with MEMC frame insertion provides exceptional motion clarity. TCL’s High Brightness Direct LED Backlight produces brighter images for an enhanced viewing experience for all your favorite movies and TV shows. Now featuring the TCL AIPQ Processor that optimizes each scene for an unrivaled cinematic experience. Experience the latest sound technologies with Dolby Atmos. TCL Q51K Series Smart TVs: a Smart Value 4K QLED TV.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li><strong>QLED Quantum Dot Color</strong> - Experience over a billion vibrant shades for richer, more realistic color. From vivid sunsets to fast-paced sports, QLED delivers a picture that pops compared with basic LED TVs. - Perfect for movie lovers, sports fans, and anyone who wants color that feels real.</li>  <li><strong>High Brightness LED Backlight</strong> - Brighter highlights, bolder contrast, and crisp detail—even in bright rooms or daytime viewing. - Perfect for open-concept living rooms or sunny family spaces.</li>  <li><strong>HDR PRO+ with Dolby Vision, HDR10+, and HLG</strong> - Enjoy cinematic contrast and accurate color with every frame thanks to today’s most advanced HDR formats. - Perfect for streaming blockbusters or HDR content from Netflix, Disney+, and Prime Video.</li>  <li><strong>Google TV with Gemini </strong>– Stop scrolling, start watching. Skip the endless scrolling and chat with Gemini to discover movies and shows tailored for you.</li>  <li><strong>TCL AIPQ Processor</strong> - The smart AIPQ Engine analyzes content in real time to optimize brightness, contrast, and color—so everything you watch looks incredible. - Perfect for binge-watchers who want consistent quality across every show.</li>  <li><strong>Dolby Atmos + DTS Virtual:X Audio</strong> - Immerse yourself in 3D sound that fills your space. Every voice, soundtrack, and explosion sounds rich and natural—no soundbar required. - Perfect for family movie nights and gamers who want theater-like audio.</li>  <li><strong>Auto Game Mode (ALLM)</strong> - Automatically switches to low-latency mode for smoother, faster gameplay and instant on-screen response. - Perfect for gamers who demand lightning-fast action with no lag.</li>  <li><strong>Google TV with Voice Remote</strong> - All your favorite apps, shows, and live channels in one easy-to-use interface—now with simple voice control. Just say it to find it: “Play Ted Lasso” or “Open YouTube.” Built-in Chromecast makes sharing from your phone instant. - Perfect for busy families and anyone who wants hands-free control and streaming simplicity.</li>  <li><strong>TCL TV+ Free Streaming</strong> - Discover over 350 free live channels and thousands of on-demand movies and shows—no subscriptions or logins required. TCL TV+ puts endless entertainment at your fingertips right out of the box. - Perfect for cord-cutters and families who want instant, free entertainment value.</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/919bea9a-9fd3-47b1-89cd-df138481b555_video_walmart.mp4",
        "poster": "https://i5.walmartimages.com/seo/TCL-65-Q-Series-QLED-4K-UHD-HDR-Smart-Google-TV-NEW-2025-Dolby-Vision-Dolby-Atmos-Motion-Rate-240-HDR-10-Auto-Game-Mode-65Q51K_27807346-fdd7-4daa-9714-8ab7f9b36162.09fab10f056b8a063ef0417f2b839283.jpeg",
        "title": "Q51K Product Video"
      },
      {
        "url": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/14513322750_20261208021823234860/14513322750-intro-video-high.mp4",
        "poster": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/14513322750_20261208021823234860/14513322750-poster-1796697023.jpg",
        "title": "360° / Feature Video"
      },
      {
        "url": "https://vds.prod.walmartimages.com/dam/v2/assets/ECOMMERCE/WMT/b5aeef67-4801-4e96-90a2-c51d75eed32c/1/files/9dcc1c30-671f-4a30-bf2c-3bf89b53958a/14513322750_1790734814.mp4",
        "poster": "https://i5.walmartimages.com/seo/TCL-65-Q-Series-QLED-4K-UHD-HDR-Smart-Google-TV-NEW-2025-Dolby-Vision-Dolby-Atmos-Motion-Rate-240-HDR-10-Auto-Game-Mode-65Q51K_27807346-fdd7-4daa-9714-8ab7f9b36162.09fab10f056b8a063ef0417f2b839283.jpeg",
        "title": "Overview Video"
      }
    ]
  },
  {
    "id": "7766121878",
    "title": "VIZIO 50\" Class Quantum 4K QLED HDR Smart TV (VQD50R-10)",
    "brand": "VIZIO",
    "handle": "vizio-50-class-quantum-4k-qled-hdr-smart-tv-vqd50r-10",
    "url": "/products/vizio-50-class-quantum-4k-qled-hdr-smart-tv-vqd50r-10",
    "category": "tv-audio",
    "price": "₹1,999.00",
    "comparePrice": "₹25,399.00",
    "badge": "",
    "rating": 4.3,
    "reviewsCount": 7966,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/VIZIO-50-Class-Quantum-4K-QLED-HDR-Smart-TV-NEW-VQD50M-0809_2eed39f3-0380-49dc-9e0e-da061b34a549.86b51b75cd6ee7448bf6514265dcd2a6.jpeg",
    "localFallbackImage": "Image/walmart/7766121878/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/VIZIO-50-Class-Quantum-4K-QLED-HDR-Smart-TV-NEW-VQD50M-0809_2eed39f3-0380-49dc-9e0e-da061b34a549.86b51b75cd6ee7448bf6514265dcd2a6.jpeg",
      "https://i5.walmartimages.com/asr/15451f47-4923-438f-a376-1bdfa937a278.29b32e080f235d7c24caebbc32f07575.jpeg",
      "https://i5.walmartimages.com/asr/bf71643b-d06d-4cca-b99a-5aa7f7074521.93bcee18c1c48856ff77edbabbe113e2.jpeg",
      "https://i5.walmartimages.com/asr/828fdd85-b14b-4405-87f4-da3553eaa185.d0dd545089cac4add4082e32fca5504c.jpeg",
      "https://i5.walmartimages.com/asr/14b066d5-fadf-433b-8f62-387077edeab2.9de63b1a14109fc7522dfff28dcbeaba.jpeg",
      "https://i5.walmartimages.com/asr/6a72299b-f717-4b56-9cd0-b332314ba86c.8b18d59d7cb3ff365e4021d37d84bf00.jpeg",
      "https://i5.walmartimages.com/asr/8c62f8bf-a6f8-46d1-b1b6-3849b84872ee.0288d2ca43ffe8bb024b624c5d6f22fc.jpeg",
      "https://i5.walmartimages.com/asr/2e1d74af-f910-4c27-84c4-e2472b41b0a7.9f59c672a76adb38f9bfe20ea1bf0312.jpeg",
      "https://i5.walmartimages.com/asr/8d1a222f-fd36-4d39-a4c4-bc04ce307fc1.5a5f568126b797de40bb23c6fa83eb1f.jpeg",
      "https://i5.walmartimages.com/asr/3c56c627-b1a1-452b-80d7-34dc1c96f24d.be1d62e8e472666e8439ee7771c55677.jpeg",
      "https://i5.walmartimages.com/asr/5fc73ddf-eec4-4b8a-a429-ed9fc9308e58.e55615f969913210a2d0b60cc9bb9f1d.jpeg",
      "https://i5.walmartimages.com/asr/9d5d86d5-225d-4fdd-9cc1-f2ea0812638f.b21b597eb987b29c04e4cd95bebe7199.jpeg"
    ],
    "specs": [
      {
        "name": "Resolution",
        "value": "3840 x 2160"
      },
      {
        "name": "Screen size",
        "value": "49.5 in"
      },
      {
        "name": "Display",
        "value": "QLED"
      },
      {
        "name": "High dynamic range format",
        "value": "Dolby Vision, HDR10+, HDR10, HLG"
      },
      {
        "name": "Brand",
        "value": "VIZIO"
      },
      {
        "name": "Platform",
        "value": "VIZIO OS"
      },
      {
        "name": "Tv features",
        "value": "Bluetooth, Closed Captioning, High Dynamic Range, Virtual Assistant Compatible, Voice control"
      },
      {
        "name": "Refresh rate",
        "value": "60 Hz"
      },
      {
        "name": "Sound technology",
        "value": "DTS Virtual:X"
      },
      {
        "name": "Streamers",
        "value": "Apple+"
      },
      {
        "name": "Virtual asst.",
        "value": "Google Home, Alexa, Apple Home"
      },
      {
        "name": "HDMI number",
        "value": "3"
      },
      {
        "name": "Accessories included",
        "value": "Voice Remote"
      },
      {
        "name": "Wireless technology",
        "value": "Bluetooth"
      },
      {
        "name": "Mount type",
        "value": "Freestanding, Wall Mount"
      },
      {
        "name": "Television type",
        "value": "QLED TVs"
      },
      {
        "name": "Aspect ratio",
        "value": "16:9"
      },
      {
        "name": "Contrast ratio range",
        "value": "5000:1"
      },
      {
        "name": "Model",
        "value": "VQD50R-10"
      },
      {
        "name": "Vesa mounting pattern",
        "value": "200 x 200"
      },
      {
        "name": "Depth (without stand)",
        "value": "2.9 in"
      },
      {
        "name": "Depth (with stand)",
        "value": "11.9 in"
      },
      {
        "name": "Height (without stand)",
        "value": "25.3 in"
      },
      {
        "name": "Height (with stand)",
        "value": "28.3 in"
      },
      {
        "name": "Number of speakers",
        "value": "2"
      },
      {
        "name": "Smart tech",
        "value": "Y"
      },
      {
        "name": "Input/output type",
        "value": "HDMI"
      },
      {
        "name": "Display backlight type",
        "value": "Full Array"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Spectacular Quantum Color (QLED) and enhanced Dolby Vision HDR deliver captivating color and contrast in every scene. Enjoy faster streaming and gaming with WiFi 6 for the entertainment enthusiast. Plus, access all your favorite apps and free live TV on VIZIO OS with your free account.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li><strong>Unlock a world of entertainment</strong> - Access VIZIO OS with apps built right in, manage your app subscriptions, watch free channels, and much more. A Walmart account is required for Smart TV functionality and product updates.</li>  <li><strong>Quantum Color </strong>- Quantum Dot technology delivers over a billion vibrant shades of color for immersive content.&nbsp;</li>  <li><strong>VIZIO OS: Entertainment made easy</strong> – Gives you all the apps you want, free live TV, On Demand movies and shows with WatchFree+, and the VIZIO mobile app to control your experience.&nbsp;</li>  <li><strong>The future of connectivity</strong> - WiFi 6 supports better streaming and gaming performance in a congested Smart Home when compared to WiFi 4/5. &nbsp;&nbsp;&nbsp;</li>  <li><strong>Bluetooth listening </strong>- Pair your Bluetooth headphones and hear every word – uninterrupted.&nbsp;</li>  <li><strong>Smart home ready</strong> - Steam, control, and share all your favorite content from your Apple or Android devices directly to the TV with Apple AirPlay 2 and Google Cast. Integrate seamlessly with Apple Home, Google Assistant, and Amazon Alexa-enabled devices.</li>  <li><strong>Just say the words</strong> - It has never been easier to quickly find what to watch with the included voice remote.&nbsp;</li>  <li><strong>VIZIO mobile app</strong> - Control your TV or Soundbar, browse favorite apps, discover movies and shows, and stream WatchFree+ for free — with a single tap.​</li>  <li><strong>&nbsp;Designed for any space </strong>- A thin, sleek profile blends seamlessly into any home.</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/7766121878_20261207182151456196_v2/7766121878-intro-video-high.mp4",
        "poster": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/7766121878_20261207182151456196_v2/7766121878-poster-1796668752.jpg",
        "title": "360° / Feature Video"
      }
    ]
  },
  {
    "id": "1384714063",
    "title": "GCZ Soundbar, 120W Sound Bar for TV, 2.1 CH Soundbar with Subwoofer, HDMI/Bluetooth 5.3/AUX/Optical Connection, Wired & Wireless Speakers with Colorful Backlight",
    "brand": "GCZ",
    "handle": "gcz-soundbar-120w-sound-bar-for-tv-2-1-ch-soundbar-with-subwoofer-hdmi-bluetooth-5-3-",
    "url": "/products/gcz-soundbar-120w-sound-bar-for-tv-2-1-ch-soundbar-with-subwoofer-hdmi-bluetooth-5-3-",
    "category": "tv-audio",
    "price": "₹499.00",
    "comparePrice": "₹11,899.00",
    "badge": "",
    "rating": 4,
    "reviewsCount": 280,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/DR-J-Professional-Soundbar-120W-Sound-Bar-TV-2-1-CH-Soundbar-Subwoofer-HDMI-Bluetooth-5-3-AUX-Optical-Connection-Wired-Wireless-Speakers-Colorful-Bac_552d707d-8d36-4c7a-b0f4-bc950eeec5e5.ebc755ea45e960bfee272512e537dd66.jpeg",
    "localFallbackImage": "Image/walmart/1384714063/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/DR-J-Professional-Soundbar-120W-Sound-Bar-TV-2-1-CH-Soundbar-Subwoofer-HDMI-Bluetooth-5-3-AUX-Optical-Connection-Wired-Wireless-Speakers-Colorful-Bac_552d707d-8d36-4c7a-b0f4-bc950eeec5e5.ebc755ea45e960bfee272512e537dd66.jpeg",
      "https://i5.walmartimages.com/asr/93f9606b-e7ca-4dcb-9dcb-4db3cf00a4e1.7dab38b0a74576318a3e15e39537bddd.jpeg",
      "https://i5.walmartimages.com/asr/d529cd36-9b6b-4577-8119-1861b2097bce.3dd5c831cfacffda9549cf262b3fa7dc.jpeg",
      "https://i5.walmartimages.com/asr/760d3b21-694e-44cc-b319-63c5320faeb7.017a71d41a57b0556040449a0ed3cd9e.jpeg",
      "https://i5.walmartimages.com/asr/e6a50688-d161-4cb3-97cc-9f505c2972e9.76a40272f6906a76369319cd89b97c13.jpeg",
      "https://i5.walmartimages.com/asr/75a25878-340e-4b7d-b11a-1b88a1805cb7.4f121a14c10bc4e2144509020b32c133.jpeg",
      "https://i5.walmartimages.com/asr/6c9316bf-bc0e-4672-bd6c-898ebd864805.6eb40d610ed82effbd18ccf74e113922.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "GCZ"
      },
      {
        "name": "Sound technology",
        "value": "Stereo"
      },
      {
        "name": "Speaker config.",
        "value": "2.1"
      },
      {
        "name": "Wireless",
        "value": "Bluetooth"
      },
      {
        "name": "Accessories",
        "value": "Remote Control"
      },
      {
        "name": "In/Out type",
        "value": "HDMI"
      },
      {
        "name": "Features",
        "value": "With Subwoofer"
      },
      {
        "name": "Peak audio power handling",
        "value": "240 W"
      },
      {
        "name": "Rms power rating",
        "value": "120 W"
      },
      {
        "name": "Inputs/Outputs",
        "value": "HDMI, Optical, AUX"
      },
      {
        "name": "Input/output quantity",
        "value": "3"
      },
      {
        "name": "Power type",
        "value": "Corded Electric"
      },
      {
        "name": "Color",
        "value": "Black"
      },
      {
        "name": "Length",
        "value": "17.16 in"
      },
      {
        "name": "Thickness",
        "value": "7.02 in"
      },
      {
        "name": "Width",
        "value": "13.26 in"
      },
      {
        "name": "Recommended location",
        "value": "Indoor"
      },
      {
        "name": "Piece count",
        "value": "2"
      },
      {
        "name": "Output mode",
        "value": "Surround"
      },
      {
        "name": "Model name",
        "value": "BT109"
      },
      {
        "name": "Model",
        "value": "BT109"
      },
      {
        "name": "Assembled product weight",
        "value": "4.9 lb"
      },
      {
        "name": "Color category",
        "value": "Black"
      },
      {
        "name": "Manufacturer",
        "value": "GCZ"
      },
      {
        "name": "Wireless",
        "value": "Y"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">This soundbar is a high-performance audio solution featuring a powerful subwoofer for deep, rich bass. Its stylish and dynamic backlight design adds a modern aesthetic to your room. With a 2.1 channel configuration, it delivers immersive 3D surround sound, making it perfect for movies, games, and music. Equipped with Bluetooth 5.3 for seamless wireless connectivity and HDMI for easy integration with your TV and other devices.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>【12-LED Light Strip】The soundbar features a dynamic color LED strip that automatically adjusts its length based on the volume of the sound. At maximum volume, the LED strip is fully illuminated, providing a visual indicator. You can long press the power button to turn off the LED strip.</li>  <li>【Perfect for Game Night &amp; Home Theater】Upgrade your living room for soccer matches, movie marathons, and immersive gaming sessions.</li>  <li>【Soundbar with Subwoofer】Packed with 2 full-range speakers, a large-size subwoofer, this soundbar can deliver strong, heavy bass and crystal-clear sound. 6.5 inch subwoofer has a better dynamic response, allowing you immersed in music, movie and gaming.</li>  <li>【Wireless &amp; Wired Connection】Bluetooth 5.3 provides stable and efficient wireless connections to smart devices. We also provide auxiliary cable, HDMI, Optical, and AUX cables make it easy to connect the soundbar to TVs, PCs, and gaming consoles, ensuring a simple and convenient setup.</li>  <li>【DSP with 10 EQ Modes】Built-in DSP ensures stable audio performance. You can customize the sound to your liking for various situations, switch between 10 different EQ modes to find the perfect sound for any occasion.</li>  <li>【Button &amp; Remote Control】Whether you use the buttons or the remote control, you can see the current mode and volume through the display (the maximum volume rating is 32, with a decibel level of 120db). Furthermore, with the remote control, you have the freedom to activate the DSP, adjust the bass and treble, or turn off the LED display. We provide replace remote control for free.</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/e11a90c2-40a0-4418-aa33-0f3b9077a6ac_video_testsuccessvideo.mp4",
        "poster": "https://i5.walmartimages.com/seo/DR-J-Professional-Soundbar-120W-Sound-Bar-TV-2-1-CH-Soundbar-Subwoofer-HDMI-Bluetooth-5-3-AUX-Optical-Connection-Wired-Wireless-Speakers-Colorful-Bac_552d707d-8d36-4c7a-b0f4-bc950eeec5e5.ebc755ea45e960bfee272512e537dd66.jpeg",
        "title": "GCZ Soundbar"
      }
    ]
  },
  {
    "id": "450557359",
    "title": "Vivitar WiFi 4K HD Digital Video Camera with Built-In Night Vision and 3\" Touch Rotational Display for Vlogging",
    "brand": "Vivitar",
    "handle": "vivitar-wifi-4k-hd-digital-video-camera-with-built-in-night-vision-and-3-touch-rotati",
    "url": "/products/vivitar-wifi-4k-hd-digital-video-camera-with-built-in-night-vision-and-3-touch-rotati",
    "category": "tv-audio",
    "price": "₹499.00",
    "comparePrice": "₹9,199.00",
    "badge": "",
    "rating": 3.9,
    "reviewsCount": 974,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Vivitar-4K-HD-Digital-Video-Camera-with-WiFi-Built-in-Night-Vision-and-3-Touch-Rotational-Display_ef8e7838-95ba-4da4-ad7b-8f0c0736be2a.93664751d70baa6925893277253e60b5.jpeg",
    "localFallbackImage": "Image/walmart/450557359/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Vivitar-4K-HD-Digital-Video-Camera-with-WiFi-Built-in-Night-Vision-and-3-Touch-Rotational-Display_ef8e7838-95ba-4da4-ad7b-8f0c0736be2a.93664751d70baa6925893277253e60b5.jpeg",
      "https://i5.walmartimages.com/asr/dc9ec002-b713-4a61-8af7-3d2704c2b161.a1b7cade1151331c1254224b23fedd84.jpeg",
      "https://i5.walmartimages.com/asr/2addb1c7-9860-4485-b7c5-60e2f5ddcfd7.4f5895b5e5b0eded23ba9ccc6e8ca13a.jpeg",
      "https://i5.walmartimages.com/asr/dad4392b-16b7-4e5d-af73-97e8e83c62e4.b02ecdf9b1dc443ce1a37949156f364f.jpeg",
      "https://i5.walmartimages.com/asr/ea7de9ae-f482-48c9-934f-5933b57774a2.342d17f9a0cf7116a0c1ac6eb9a7fc0c.jpeg",
      "https://i5.walmartimages.com/asr/510ebdc2-1afb-40d8-8716-9c9c58954fff.3798fa5fd0e8a8eda512f25f41d4fd13.jpeg",
      "https://i5.walmartimages.com/asr/e427c920-c2f1-4189-be93-a771eea296fa.88f89c20cc9607c79861f34ca65686c1.jpeg",
      "https://i5.walmartimages.com/asr/ea31a35a-f362-4846-80d8-9c657d22f00c.ac1ca99991fb2ac8837e4688ed16b2dd.jpeg",
      "https://i5.walmartimages.com/asr/b153e255-8659-4a64-b68d-4a56d56e874c.5f3bf2a882aaa49ce577ad5529be860c.jpeg",
      "https://i5.walmartimages.com/asr/4125971d-7503-4806-bdb9-877b51ad90a0.90c84a440cea41c693e483024188823c.jpeg",
      "https://i5.walmartimages.com/asr/dc163885-238c-4169-9d94-97b25dde75ab.c21e31e5d2e63efccd27a50a279ce0fb.jpeg"
    ],
    "specs": [
      {
        "name": "Resolution",
        "value": "4K UHD"
      },
      {
        "name": "Brand",
        "value": "Vivitar"
      },
      {
        "name": "Video camera type",
        "value": "Camcorders"
      },
      {
        "name": "Screen size",
        "value": "3 in"
      },
      {
        "name": "Mem card type",
        "value": "Secure Digital"
      },
      {
        "name": "Megapixels",
        "value": "56 MP"
      },
      {
        "name": "Lens type",
        "value": "Standard Lens"
      },
      {
        "name": "Model name",
        "value": "DVR4K-BLK"
      },
      {
        "name": "Model",
        "value": "DVR4K-BLK"
      },
      {
        "name": "Format",
        "value": "4K"
      },
      {
        "name": "Digital zoom",
        "value": "18x"
      },
      {
        "name": "Wireless",
        "value": "Wi-Fi"
      },
      {
        "name": "Inputs/Outputs",
        "value": "HDMI"
      },
      {
        "name": "In/Out type",
        "value": "Wireless"
      },
      {
        "name": "Connection",
        "value": "Hot shoe, mic jack, tripod mount, Mini USB, HDMI &nbsp;output"
      },
      {
        "name": "Maximum aperture",
        "value": "f/1.4"
      },
      {
        "name": "Lens diameter",
        "value": "35 mm"
      },
      {
        "name": "Video camera microphone type",
        "value": "Recording Microphones"
      },
      {
        "name": "Accessories included",
        "value": "Includes Camcorder"
      },
      {
        "name": "Power adapter type",
        "value": "USB Power Adapter"
      },
      {
        "name": "Color",
        "value": "Black"
      },
      {
        "name": "Color category",
        "value": "Black, Silver, Multicolor"
      },
      {
        "name": "Manufacturer",
        "value": "Vivitar"
      },
      {
        "name": "Assembled product weight",
        "value": "1.1 lb"
      },
      {
        "name": "Retail packaging",
        "value": "Set"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Capture memories as they happen—day or night—with the Vivitar 4K Pro Camcorder. Record 4K HD videos and take 56 megapixel still images with clarity and ease thanks to the 3\" LCD touchscreen monitor and included remote control. 18x super digital zoom helps you get closer to the action, while a built-in infrared light provides the ability to shoot in both low-light and nighttime conditions. This video camera is perfect for everyone including ghost hunting, youtube, action sports, and more!</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><p><strong>Vivitar 4K Digital Camcorder with WiFi, 3\" Touch Rotational Display</strong></p> <ul>  <li>4K Ultra HD video</li>  <li>18x Super digital zoom</li>  <li>Lightweight and compact body&nbsp;</li>  <li>3\" rotatable full color LCD touch display</li>  <li>Built-in Wifi</li>  <li>Night Vision</li>  <li>Rechargeable Lithium Ion battery</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/61418446-3992-49be-92eb-d0ce92515ea7_video_walmart.mp4",
        "poster": "https://i5-richmedia.walmartimages.com/asr-rm/239137f2-eec3-4502-ae15-27f4dfa10733_video_walmart.jpg",
        "title": "Vivitar 4k Camcorder"
      }
    ]
  },
  {
    "id": "18514323028",
    "title": "Epson EcoTank ET-2903 Wireless All-in-One Color Supertank Printer with up to 3 Years of Ink, Refillable Tanks, Perfect for Home, 11 PPM, 1.44\" Color Screen, Built-in Scanner – White",
    "brand": "Epson",
    "handle": "epson-ecotank-et-2903-wireless-all-in-one-color-supertank-printer-with-up-to-3-years-",
    "url": "/products/epson-ecotank-et-2903-wireless-all-in-one-color-supertank-printer-with-up-to-3-years-",
    "category": "tv-audio",
    "price": "₹599.00",
    "comparePrice": "₹16,999.00",
    "badge": "",
    "rating": 4.4,
    "reviewsCount": 1451,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Epson-EcoTank-ET-2903-Wireless-All-in-One-Color-Supertank-Printer-3-Years-Ink-Refillable-Tanks-Perfect-Home-11-PPM-1-44-Color-Screen-Built-in-Scanner_28da0105-e04e-41ca-9b30-4075e4e8637d.a0e43d3fd25f1f737390a91146a1f340.jpeg",
    "localFallbackImage": "Image/walmart/18514323028/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Epson-EcoTank-ET-2903-Wireless-All-in-One-Color-Supertank-Printer-3-Years-Ink-Refillable-Tanks-Perfect-Home-11-PPM-1-44-Color-Screen-Built-in-Scanner_28da0105-e04e-41ca-9b30-4075e4e8637d.a0e43d3fd25f1f737390a91146a1f340.jpeg",
      "https://i5.walmartimages.com/asr/30d6bbb2-ab38-489a-b345-0d208562648c.92d57b41086bc3b3de6b9fdfabcd233f.jpeg",
      "https://i5.walmartimages.com/asr/1227e6dc-5ff8-4410-abae-5ef568d6cce7.150ca7d0ce3442cea6c55da2bc7a139d.jpeg",
      "https://i5.walmartimages.com/asr/9abe628e-12a3-42d1-b827-9c1fab6d9af8.38915cbbd6e6e96b040c118479c25b2a.jpeg",
      "https://i5.walmartimages.com/asr/078f11a7-f8cf-4660-8e87-530d8bb5fc8e.868d1c71c9c55eaa5135c166a6028d33.jpeg",
      "https://i5.walmartimages.com/asr/de55b9ff-f375-4d6a-8ce9-e7558fd94bbf.ed5be54dee4d1c62987f4d1e6c71c755.jpeg",
      "https://i5.walmartimages.com/asr/ac5196ee-b503-453f-9aff-f3337c36ca8c.0a7069bd8b808b9b23c7eb9b3097ce50.jpeg",
      "https://i5.walmartimages.com/asr/0d9b4ccc-4f1c-4515-808f-dcc5096600a4.03421d7b5578e4c50cee21fb79937004.jpeg",
      "https://i5.walmartimages.com/asr/b9d8ac1d-41df-4bf0-987e-e9d0e9672a4a.f8403a425080737df3b0226dd1462883.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "Epson"
      },
      {
        "name": "Printing tech",
        "value": "Inkjet"
      },
      {
        "name": "Printer functions",
        "value": "Print, Copy, Scan"
      },
      {
        "name": "Pages per min.",
        "value": "11 ppm"
      },
      {
        "name": "Mono color",
        "value": "Color"
      },
      {
        "name": "Paper size",
        "value": "3.5\" x 5\", 4\" x 6\", 5\" x 7\", 8\" x 10\", 8.5\" x 11\", 8.5\" x 14\""
      },
      {
        "name": "Maximum print resolution",
        "value": "5760 dpi"
      },
      {
        "name": "Printed page method",
        "value": "Simplex"
      },
      {
        "name": "Has automatic document feeder",
        "value": "N"
      },
      {
        "name": "Wireless",
        "value": "Wi-Fi"
      },
      {
        "name": "Compatible OS",
        "value": "Windows, macOS, Chromebook OS, iOS, Android"
      },
      {
        "name": "Features",
        "value": "Mobile Device Printing"
      },
      {
        "name": "Maximum scan paper size",
        "value": "8.5 x 11"
      },
      {
        "name": "Maximum scanner resolution",
        "value": "2400 dpi"
      },
      {
        "name": "Maximum image resolution",
        "value": "5760 x 1440"
      },
      {
        "name": "Product multifunction descriptor",
        "value": "3-in-1"
      },
      {
        "name": "Pages per min",
        "value": "6 Pages Per Minute"
      },
      {
        "name": "Copy speed",
        "value": "7 ppm"
      },
      {
        "name": "First page print speed",
        "value": "10 s"
      },
      {
        "name": "Maximum print width",
        "value": "8.5 in"
      },
      {
        "name": "Maximum print length",
        "value": "14 in"
      },
      {
        "name": "Input/output type",
        "value": "Wireless"
      },
      {
        "name": "Inputs & outputs",
        "value": "USB, Wi-Fi"
      },
      {
        "name": "Model name",
        "value": "EcoTank ET-2903"
      },
      {
        "name": "Model",
        "value": "C11CL63203"
      },
      {
        "name": "Color",
        "value": "White"
      },
      {
        "name": "Color category",
        "value": "White"
      },
      {
        "name": "Manufacturer",
        "value": "Epson"
      },
      {
        "name": "Assembled product weight",
        "value": "9.3 lb"
      },
      {
        "name": "Input/output quantity",
        "value": "1"
      },
      {
        "name": "Power type",
        "value": "Corded Electric"
      },
      {
        "name": "Accessories included",
        "value": "Power cord, 1 bottle of 522 black (65 ml), 1 bottle each of 522 Cyan. Magenta, Yellow (65 ml)"
      },
      {
        "name": "Ink container type",
        "value": "Ink Tank Refill"
      },
      {
        "name": "Ink refill code",
        "value": "T522"
      },
      {
        "name": "Display screen length",
        "value": "1.44 in"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Introducing the EcoTank ET-2903—Perfect for Easy, Everyday Home Printing. Say goodbye to expensive cartridges with the Epson EcoTank ET-2903, the newest innovation from a recognized leader in photographic printing. Combining simplicity with a modern design, the ET-2903 features advanced technology that enhances both performance and print quality, making it an ideal choice for everyday printing—including content created by AI. Powered by Heat-Free technology, the ET-2903 delivers print speeds faster than its predecessor³. And unlike conventional thermal inkjet printers, its unique permanent printhead is engineered to last the life of the printer. Designed to be simple and error-free, refilling ink is a breeze with large ink tanks and uniquely keyed EcoFit bottles—no mess, no stress and no ink bottle mix-ups. And with enough ink in the box to last up to three years⁴, you'll enjoy affordable, worry-free color printing without the hassle of frequently replacing cartridges. Featuring built-in USB and Wi-Fi for seamless connectivity, along with the user-friendly Epson Smart Panel app⁵, you can easily print, scan, and more directly from your computer or wireless mobile device⁶. Choose Epson EcoTank, the World’s #1 Selling Supertank Printer². With more than 100 million units sold globally⁷ across seven generations of innovation, EcoTank consistently delivers affordable, photo-quality prints, making it a reliable choice for all your printing needs.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li><strong>INCREDIBLE VALUE</strong> — Epson EcoTank includes enough ink to last up to 3 years⁴. And if you run low, you’ll save up to 90% with replacement ink bottles vs. ink cartridges⁸</li>  <li><strong>WORRY-FREE PRINTING</strong> — Epson EcoTank comes with enough ink to print up to 3,600 pages black/6,500 color⁹ for fewer out-of-ink frustrations. Each replacement ink bottle set is equivalent to about 80 cartridges¹⁰</li>  <li><strong>SIMPLE INK REFILLING</strong> — Supersized ink tanks and uniquely keyed EcoFit bottles make refilling ink simple—no mess, no stress and no ink bottle mix-ups; fits in virtually any workspace</li>  <li><strong>THE WORLD’S #1 SELLING SUPERTANK PRINTER²</strong> — Epson invented EcoTank to revolutionize the way people print; we’ve sold 100 million EcoTanks worldwide⁷ and this is our 7th generation of cartridge-free printers</li>  <li><strong>KEY PRODUCTIVITY FEATURES</strong> — 11 black/6 color ISO ppm print speeds with zero warmup time, 100-sheet paper tray, high-resolution flatbed scanner and a 1.44\" color display for simple navigation</li>  <li><strong>STUNNING PHOTOGRAPHIC PRINT QUALITY</strong> — High 5760 x 1440 dpi print resolution for exceptional photos and text; enjoy amazing image quality on a wide range of media</li>  <li><strong>WIRELESS &amp; MOBILE PRINTING⁶</strong> — Print and scan from the convenience of your smart device with enhanced mobile printing from the Epson Smart Panel app⁵; supports Apple AirPrint, Mopria Print Service and Mopria Scan</li>  <li><strong>ENGINEERED FOR RELIABILITY</strong> — Epson Heat-Free technology delivers a unique permanent printhead designed to last the life of the printer, plus professional-grade reliability with duty cycle more robust than its predecessor³</li>  <li><strong>ZERO CARTRIDGE WASTE</strong> — Join the club with the millions of EcoTank owners who’ve already helped to reduce millions of pounds¹¹ of plastic from going into landfills</li>  <li><strong>USE GENUINE EPSON INK</strong> ― For optimal print quality and performance. Non-genuine ink could cause damage not covered by the printer’s limited warranty</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://vds.prod.walmartimages.com/dam/v2/assets/ECOMMERCE/WMT/e3365a1e-d8e1-4c44-a47b-818dcd19a617/1/files/d8c33f9d-34eb-4d00-91e0-416f6e1f70e7/18514323028_1790698790.mp4",
        "poster": "https://i5.walmartimages.com/seo/Epson-EcoTank-ET-2903-Wireless-All-in-One-Color-Supertank-Printer-3-Years-Ink-Refillable-Tanks-Perfect-Home-11-PPM-1-44-Color-Screen-Built-in-Scanner_28da0105-e04e-41ca-9b30-4075e4e8637d.a0e43d3fd25f1f737390a91146a1f340.jpeg",
        "title": "Overview Video"
      }
    ]
  },
  {
    "id": "20545066244",
    "title": "Lcxmtv 12,000 BTU Mini Split AC & Heat Pump System, 115V Smart Inverter Air Conditioner for Room up to 750 Sq. Ft, Wi-Fi Enabled, Works with Alexa",
    "brand": "Lcxmtv",
    "handle": "lcxmtv-12-000-btu-mini-split-ac-heat-pump-system-115v-smart-inverter-air-conditioner-",
    "url": "/products/lcxmtv-12-000-btu-mini-split-ac-heat-pump-system-115v-smart-inverter-air-conditioner-",
    "category": "home",
    "price": "₹7,599.00",
    "comparePrice": "₹67,999.00",
    "badge": "",
    "rating": 4.3,
    "reviewsCount": 3,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/Lcxmtv-12-000-BTU-Mini-Split-AC-Heat-Pump-System-115V-Smart-Inverter-Air-Conditioner-for-Room-up-to-750-Sq-Ft-Wi-Fi-Enabled-Works-with-Alexa_90e71320-e544-49dd-b155-95754467f6d8.cd887e6873e57424a6967dee659d37da.jpeg",
    "localFallbackImage": "Image/walmart/20545066244/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Lcxmtv-12-000-BTU-Mini-Split-AC-Heat-Pump-System-115V-Smart-Inverter-Air-Conditioner-for-Room-up-to-750-Sq-Ft-Wi-Fi-Enabled-Works-with-Alexa_90e71320-e544-49dd-b155-95754467f6d8.cd887e6873e57424a6967dee659d37da.jpeg",
      "https://i5.walmartimages.com/asr/1566365b-5eaf-44b8-b113-1d9c2cdef8c1.1aae8684524005ef17783d861058bcd8.jpeg",
      "https://i5.walmartimages.com/asr/b3bd30a0-a903-4b50-ac26-e168bfa9ea70.8a00044db73713b8a330cba48a689b3f.jpeg",
      "https://i5.walmartimages.com/asr/5f94b73a-170b-4b04-9c29-a6af985d252c.35135ba2f7b4d881837071acf4394b7c.jpeg",
      "https://i5.walmartimages.com/asr/b5da3446-0c51-4352-bc23-2863ba766e4e.78601408a4bf0d31c25f093f444a5f21.jpeg",
      "https://i5.walmartimages.com/asr/bfeb02f0-8c44-44d2-adc9-ce8ba552c74d.95fef07bd9cd1b235578768edef35f37.jpeg",
      "https://i5.walmartimages.com/asr/182c0c80-92e4-4e92-9f3b-932d1067dc99.fb30bd7ee9d2e9c5e03455e9ecafe607.jpeg",
      "https://i5.walmartimages.com/asr/1d0e2d89-eb28-4183-9c85-6962981bc0f1.a3901b8b3f60fa4e7686d42b1fc3f880.jpeg",
      "https://i5.walmartimages.com/asr/6f407c80-78fd-497f-8bc7-96d97fc2968b.787c052c44f06e9c21945bf16a8af74b.jpeg",
      "https://i5.walmartimages.com/asr/434b4871-d74e-4217-a32f-e466cb460e5d.45e2cf69f3d19b91780efeda6a9a9f52.jpeg"
    ],
    "specs": [
      {
        "name": "Air conditioner type",
        "value": "Mini-Split Air Conditioner & Heat Pumps"
      },
      {
        "name": "Btu",
        "value": "12000"
      },
      {
        "name": "Coverage area",
        "value": "750 sq ft"
      },
      {
        "name": "Cooling rate",
        "value": "12000 BTU"
      },
      {
        "name": "Brand",
        "value": "Lcxmtv"
      },
      {
        "name": "Mount type",
        "value": "Wall Mount"
      },
      {
        "name": "Features",
        "value": "Energy Efficient, Remote Controlled, Automatic Defrost Control, Automatic Shut-Off, Overload Protection, Self-Diagnostic Technology, Short Cycle Protection, Sleep Mode, Timer, Wi-Fi Capable"
      },
      {
        "name": "Volts",
        "value": "115 Volts"
      },
      {
        "name": "Has written warranty",
        "value": "No"
      },
      {
        "name": "Decibel rating",
        "value": "29 dB"
      },
      {
        "name": "Filter type",
        "value": "Reusable, Washable"
      },
      {
        "name": "Heating rate",
        "value": "12000 BTU"
      },
      {
        "name": "Color",
        "value": "White"
      },
      {
        "name": "Dimensions",
        "value": "32.09 x 11.34 x 7.68 in"
      },
      {
        "name": "Weight",
        "value": "70 lb"
      },
      {
        "name": "Items included",
        "value": "1*Indoor Unit, 1*Outdoor Unit, 1* Remote Control, A series of Installation Accessories"
      },
      {
        "name": "Recommended use",
        "value": "Residential"
      },
      {
        "name": "Has nrtl listing certification",
        "value": "N"
      },
      {
        "name": "Minimum indoor temperature",
        "value": "60 F"
      },
      {
        "name": "Model",
        "value": "LCAC-12AG1"
      },
      {
        "name": "Number of speeds",
        "value": "3"
      },
      {
        "name": "Number of settings",
        "value": "31"
      },
      {
        "name": "Number of heat settings",
        "value": "31"
      },
      {
        "name": "Piece count",
        "value": "2"
      },
      {
        "name": "Number of hoses",
        "value": "1"
      },
      {
        "name": "Number of zones",
        "value": "0"
      },
      {
        "name": "Power rating",
        "value": "0.98 kVA"
      },
      {
        "name": "Amps",
        "value": "8.6 A"
      },
      {
        "name": "Watts",
        "value": "980 Watts"
      },
      {
        "name": "Cord length",
        "value": "4.9 ft"
      },
      {
        "name": "Hose length",
        "value": "6.65 ft"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\"><br>  Warm Notice:  <br>  1. please confirm VOLTAGE before making purchase  <br>  2. The item comes in TWO boxes and delivery time may be different per box, please don't misunderstand that item lost if you only receive 1 box, the second box supposed to be delivered soon after getting first box  <br>  3. The installation of this equipment should be done only by a Licensed HVAC Installer.  <br> <br>  Specifications:  <br>  • Color: White  <br>  • Material: Metal, Aluminum, Copper, AS  <br>  • Cooling Capacity: 12,000 Btu/h  <br>  • Heating Capacity: 12,000 Btu/h  <br>  • EER Cooling: SEER2 18.1 Btu/Wh  <br>  • COP Heating: HSPF2 8.2 Btu/Wh  <br>  • Rated Power Input: 980W  <br>  • Rated Current: 8.6A  <br>  • Rated Voltage /Frequency: 115V/60Hz  <br>  • Refrigerant Type: R32  <br>  • Indoor Noise Level: 29 dB  <br>  • Outdoor Noise Level: 50 dB  <br>  • Temp. Setting: 60°F–90°F  <br>  • Timer: 1-24h  <br>  • Indoor Unit Dimensions: 32.09\" x 11.34\" x 7.68\" (L x W x H)  <br>  • Outdoor Unit Dimensions: 26.77\" x 9.69\" x 18.12\" (L x W x H)  <br>  • Net Weight of Indoor Unit: 18 lbs  <br>  • Net Weight of Outdoor Unit: 60.5 lbs  <br>  • Coverage Area: 600-750 sq.ft  <br>  • Air Flow Volume: 650 m3/h  <br>  • Power Supply Cord: 4.9ft  <br> <br>  Package Includes:  <br>  1*Indoor Unit  <br>  1*Outdoor Unit  <br>  1* Remote Control  <br>  A series of Installation Accessories</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>【Powerful 12,000 BTU All-Season Comfort】 Engineered for reliable year-round climate control, this 12,000 BTU ductless mini split AC and heat pump system delivers rapid cooling in summer and efficient heating in winter. Designed to cover spaces from 600 to 750 sq. ft., it is the perfect solution for bedrooms, living rooms, home offices, garages, and basements.</li>  <li>【7-in-1 Versatile Modes &amp; Whisper-Quiet 29 dB Operation】 Tailor your environment with 7 specialized modes (Auto, Cool, Heat, Dry/Dehumidifier, Fan, Sleep, and ECO) plus Turbo mode and a 24-hour timer. Operating at an ultra-quiet noise level as low as 29 dB with a screen-off feature, it guarantees undisturbed sleep and maximum daily comfort.</li>  <li>【High-Efficiency 18.1 SEER2 Savings】 Cut utility bills without sacrificing comfort. Rated at 18.1 SEER2 and backed by ETL &amp; AHRI certifications, the advanced inverter compressor dynamically adjusts its speed to maintain precise indoor temperatures. It delivers over 30% energy savings compared to traditional units and 10–12% higher efficiency than 17 SEER2 systems.</li>  <li>【Smart App &amp; Alexa Voice Control】 Enjoy seamless smart living with built-in Wi-Fi capability. Easily monitor and adjust temperature settings from anywhere using the free smartphone app, or use hands-free voice commands via Alexa. An ergonomic, full-function remote control is also included for easy manual operation.</li>  <li>【Easy 115V Standard Power 】 Operating on a standard 115V power supply, this unit easily connects to standard household electrical setups without the hassle or expense of rewiring for 230V circuits. Ideal for quick upgrades, room additions, and spaces where 220V/230V wiring is unavailable or difficult to install.</li>  <li>【Complete Kit, Self-Cleaning &amp; Easy Maintenance】 Includes the indoor air handler, outdoor compressor, remote, and full installation accessories with pre-charged refrigerant. A 133°F high-temp self-cleaning cycle, auto-defrost, and removable washable filters keep indoor air fresh and system performance high. (Note: Professional installation is required to ensure optimal performance and warranty compliance.)</li> </ul></div>\n</div>"
  },
  {
    "id": "19216565191",
    "title": "SimpliSafe 7-Piece Home Security System - Optional 24/7 Professional Monitoring - No Contract",
    "brand": "SimpliSafe",
    "handle": "simplisafe-7-piece-home-security-system-optional-24-7-professional-monitoring-no-cont",
    "url": "/products/simplisafe-7-piece-home-security-system-optional-24-7-professional-monitoring-no-cont",
    "category": "home",
    "price": "₹899.00",
    "comparePrice": "₹16,999.00",
    "badge": "",
    "rating": 4.4,
    "reviewsCount": 74,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/SimpliSafe-7-piece-Home-Security-System-Optional-24-7-Professional-Monitoring-No-Contract_57e693fd-60de-4572-a365-511530b413d7.d1c38890af4709ab588623b86b13ec8a.png",
    "localFallbackImage": "Image/walmart/19216565191/main.png",
    "images": [
      "https://i5.walmartimages.com/seo/SimpliSafe-7-piece-Home-Security-System-Optional-24-7-Professional-Monitoring-No-Contract_57e693fd-60de-4572-a365-511530b413d7.d1c38890af4709ab588623b86b13ec8a.png",
      "https://i5.walmartimages.com/asr/bce13882-249c-4040-bcf2-51209aba5c3f.576bf86a1cb8044bc09683634af4e0f9.png",
      "https://i5.walmartimages.com/asr/fad4adfe-32f5-40d3-921c-acc365b667b3.6e42db9b8531bf036caf39362f66bdad.png",
      "https://i5.walmartimages.com/asr/e0e6bdc8-43d6-4736-b602-e6639691f1ce.a3a5304077b651ad30ef9802b88d4950.png",
      "https://i5.walmartimages.com/asr/7ddc9e16-2586-4e0e-af5b-3cd14ad0cde8.8ff4d682d1219f258750e470924d6610.png",
      "https://i5.walmartimages.com/asr/2506568a-f9fa-4223-9c88-6520dd8c186b.e9f04de2a257382d168776d9abf7318b.jpeg",
      "https://i5.walmartimages.com/asr/f0a1dec7-d247-4a18-8624-1f0cfa206d3a.8d2090b13a22224cb9caa0c9445d184f.png",
      "https://i5.walmartimages.com/asr/045876a6-65bb-416a-8fe2-68f78fc373df.cfd38d0358b66df5631b20d41fc36529.jpeg",
      "https://i5.walmartimages.com/asr/043ccf90-e03d-4090-8c88-ee73210f0a93.22d1e43009063e036c977862b131c225.png",
      "https://i5.walmartimages.com/asr/cb47a7c2-4926-410d-b245-a06b1fe49a22.58cd3ea31c3081817a1f166cdcea17e1.png"
    ],
    "specs": [
      {
        "name": "Security alarm type",
        "value": "Home Security Alarm"
      },
      {
        "name": "Brand",
        "value": "SimpliSafe"
      },
      {
        "name": "Rec location",
        "value": "Indoor"
      },
      {
        "name": "Rec. use",
        "value": "Residential"
      },
      {
        "name": "Power type",
        "value": "Battery"
      },
      {
        "name": "Decibel rating",
        "value": "100 dB"
      },
      {
        "name": "Alert type",
        "value": "Audio Signal"
      },
      {
        "name": "Device triggers",
        "value": "Motion, Entry, Glassbreak"
      },
      {
        "name": "Features",
        "value": "Wifi Connectivity, Cordless"
      },
      {
        "name": "Number of entry sensors",
        "value": "3"
      },
      {
        "name": "Number of motion sensors",
        "value": "1"
      },
      {
        "name": "Accessories",
        "value": "Base Station, Keypad, Motion Sensor, Glassbreak Sensor, 3 Entry Sensors"
      },
      {
        "name": "Virtual asst.",
        "value": "Alexa, Google Assistant"
      },
      {
        "name": "Has nrtl listing certification",
        "value": "N"
      },
      {
        "name": "Color",
        "value": "White"
      },
      {
        "name": "Color category",
        "value": "White"
      },
      {
        "name": "Model",
        "value": "KT107-01RUS"
      },
      {
        "name": "Manufacturer",
        "value": "SimpliSafe"
      },
      {
        "name": "Retail packaging",
        "value": "Kit"
      },
      {
        "name": "Piece count",
        "value": "7"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">SimpliSafe delivers advanced security solutions that put you, your home, and your safety first. With optional professional monitoring powered by Fast Protect™ Technology, SimpliSafe combines innovative hardware with advanced AI and real people — for 24/7 professional monitoring that delivers fast emergency response when you need it most. The award-winning SimpliSafe system is effective, intuitive, and affordable – so that home can be safe and secure for everyone. You can protect every inch of your home. SimpliSafe has sensors for every room, window and door. HD security cameras for inside and out. Smarter ways to detect motion that alert you only when a threat is real. Hazard sensors that detect floods, and other threats to your home. Powerful sirens that can help stop intruders in their tracks. That’s the unmatched combination that separates SimpliSafe Home Security from the others. At SimpliSafe, we believe everyone deserves to feel safe at home. That's why our bundles are designed to be effective yet affordable. And with no long-term contracts or hidden fees. This 7-piece wireless security bundle provides 24/7 protection. The Base Station is the brains of the system. It sends alarm signals to the monitoring center with a built-in cellular connection with a professional monitoring plan, plus a back up battery that lasts up to 24 hours and a loud, 100 dB siren. The smash-safe Keypad is soft to the touch, easy to use during the day and night, and requires no plug so it can be placed anywhere. The Entry Sensors (3 total) protects your doors, windows, and cabinets and is designed to blend into the background. The Motion Sensor is designed for human detection, not pet detection. Advanced security, whole home protection. There's no safe like SimpliSafe.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>Simple to set up. Seriously secure - Get ready to protect right out of the box.</li>  <li>1 FREE month of professional monitoring for fast police response when you need it most. With optional monitoring services, our agents keep watch even when you can't, ready to instantly alert emergency responders. Starting at less than $1/day with no long-term contracts or hidden fees. (SimpliSafe products and professional monitoring services are only offered for sale and supported in the US)</li>  <li>Complete control of your system with the SimpliSafe App - Arm, disarm and protect anytime, anywhere.&nbsp;</li>  <li>Blanket a whole room - Motion sensors detect motion within 35 feet, have a 90 degree field of view and get along great with pets under 60lbs.</li>  <li>Protection for entry points - Entry Sensors protect windows, doors, and cabinets and alert you when someone tries to enter.&nbsp;</li>  <li>Detect the unique sound of breaking glass - The Glassbreak Sensor detects breaking glass and triggers an alarm.&nbsp;</li>  <li>Prepared and built for the unexpected - The Base Station has a battery that lasts up to 24 hours, a loud 100 dB siren and network backup (requires professional monitoring plan) so you stay protected even if you lose power or Wi-Fi.</li>  <li>Smash-safe Keypad - Even If an intruder smashes a Keypad, the system sends a signal to our 24/7 monitoring center (If you have a monitoring plan).</li>  <li>Smart home compatible - Arm your system at home with Google Assistant or Amazon Alexa.5.3</li> </ul></div>\n</div>"
  },
  {
    "id": "1160808411",
    "title": "Brother SE725 Sewing and Embroidery Machine with Artspira App, 50 Free Designs",
    "brand": "Brother",
    "handle": "brother-se725-sewing-and-embroidery-machine-with-artspira-app-50-free-designs",
    "url": "/products/brother-se725-sewing-and-embroidery-machine-with-artspira-app-50-free-designs",
    "category": "home",
    "price": "₹699.00",
    "comparePrice": "₹46,499.00",
    "badge": "",
    "rating": 4.3,
    "reviewsCount": 503,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Brother-SE725-Sewing-and-Embroidery-Machine-with-Artspira-App-50-Free-Designs_c466ce8a-96c7-4627-a593-dc183cb35ba2.160d25c874d8b109a5ce759c0d65b838.jpeg",
    "localFallbackImage": "Image/walmart/1160808411/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Brother-SE725-Sewing-and-Embroidery-Machine-with-Artspira-App-50-Free-Designs_c466ce8a-96c7-4627-a593-dc183cb35ba2.160d25c874d8b109a5ce759c0d65b838.jpeg",
      "https://i5.walmartimages.com/asr/2e9acc28-60c5-43cc-8379-671b86f05e7e.9380c28c8cfa45e227ba436858214866.jpeg",
      "https://i5.walmartimages.com/asr/10aebf9c-df15-4499-8983-63869d68d48b.e6fff37e94e68f09e9f16136f19e277b.jpeg",
      "https://i5.walmartimages.com/asr/36fb8b19-b3b7-4e2c-a2db-b86e57d2c16d.795cfed30675e933bf1ba1b86b878865.jpeg",
      "https://i5.walmartimages.com/asr/cbe82871-7f4e-4113-82b3-cb5d77e20a87.c41a28f3ba5e5a2dcf94e5926a979786.jpeg",
      "https://i5.walmartimages.com/asr/39065a79-6778-4316-afe8-c9a315bfcb88.c3ffaaf241a925536d06081ce44680c9.jpeg",
      "https://i5.walmartimages.com/asr/7140751a-bdce-4070-9f6c-76169774535e.91b11daeab9fbb94510c84ed8e7f870b.jpeg",
      "https://i5.walmartimages.com/asr/15ef3db9-3776-4e2f-acb5-51c5ef70d652.da721bfddc57bfa6cc498e3c28eddc97.jpeg",
      "https://i5.walmartimages.com/asr/2440f3a9-8436-4230-8519-c4d8462cc133.a721902a5c44de73f78d80301fd90710.jpeg",
      "https://i5.walmartimages.com/asr/b556219b-60c7-4043-929f-3abe8f4f9a1f.e943f96c75c99dc379bb4bb4362a6e85.jpeg",
      "https://i5.walmartimages.com/asr/29bc27ae-4fd3-4168-89dc-feb7256701a5.e824e8efbcf59fe2b7c458bd6c66e25f.jpeg",
      "https://i5.walmartimages.com/asr/fc22c46a-4b6b-4090-9889-1ba554e04933.5aae74512c03f56d4a35b8ac3a3e4398.jpeg"
    ],
    "specs": [
      {
        "name": "Sewing machine type",
        "value": "Computerized"
      },
      {
        "name": "Skill level",
        "value": "Beginner, Advanced, Expert, Intermediate"
      },
      {
        "name": "Number of stitches",
        "value": "181"
      },
      {
        "name": "Brand",
        "value": "Brother"
      },
      {
        "name": "Weight",
        "value": "15 lb"
      },
      {
        "name": "Color",
        "value": "White"
      },
      {
        "name": "Material",
        "value": "Plastic I Metal"
      },
      {
        "name": "Manufacturer",
        "value": "Brother"
      },
      {
        "name": "Model",
        "value": "SE725"
      },
      {
        "name": "Size",
        "value": "SE725- Machine Only"
      },
      {
        "name": "Has nrtl listing certification",
        "value": "N"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">The SE725 Walmart Exclusive Sewing and Embroidery Machine combines innovative technology with ease of use, making it the perfect tool for sewing and embroidery enthusiasts of all skill levels. With 103 built-in sewing stitches and 135 built-in embroidery designs, this machine offers a wide variety of options for creating both functional and decorative projects. From everyday sewing tasks like hems and seams to intricate embroidery designs, the SE725 provides the versatility you need for all your creative endeavors. Equipped with essential sewing functions such as automatic needle threading, buttonhole stitching, and adjustable stitch length and width, the SE725 makes it easy to tackle a wide range of sewing tasks with precision and ease. The 50 free downloadable embroidery designs, exclusive to Walmart, allow you to expand your creative options without additional costs. The 4\" x 4\" embroidery area provides plenty of space to work on personalized projects like t-shirts, home décor, and more. The SE725 also offers wireless connectivity, allowing you to seamlessly transfer files from your PC to the machine via the free Design Database Transfer software, eliminating the need for cables and enhancing your workflow. Plus, with the Artspira App, you can design, edit, and send embroidery patterns directly from your mobile device, giving you even more flexibility to create on the go. With a backlit LCD display and intuitive controls, the SE725 is easy to operate, making it ideal for beginners while still offering advanced features for more experienced users. Compact yet powerful, the SE725 fits perfectly into any workspace, providing high-performance capabilities without taking up too much room. The SE725 Walmart Exclusive offers exceptional value, packed with advanced features and versatility to help you grow your creativity and skills.  <p><strong>Brother SE725 Sewing &amp; Embroidery Machine Helpful Product Details:</strong></p> <p><strong>What sewing &amp; embroidery projects can I make?</strong><br>   From basic sewing and garment construction to decorative embroidery, monogramming, quilting, and personalized gifts, this machine offers versatility for a wide variety of creative projects.</p> <p><strong>What level of experience should I have to use this machine?</strong><br>   This machine is ideal for beginners but also offers the functionality needed for more advanced embroidery projects. Brother designs its machines to be easy to learn, with intuitive controls that grow with your skills over time.</p> <p><strong>What kind of fabrics can this machine handle?</strong><br>   This machine can handle many commonly used fabrics, including lightweight materials for apparel and medium-weight fabrics for home décor and crafts (including denim), when used with the appropriate needle and settings.</p> <p><strong>What kind of customer support do I get when I purchase a Brother product?</strong><br>   Brother offers reliable customer support to help you get the most out of your machine. Customers have access to product support resources, including user manuals, online help, and dedicated customer service for setup and troubleshooting questions. For additional assistance, please contact Brother Customer Service at <a href=\"tel:18775526255\">1-877-552-6255</a>.</p> <p><strong>How durable are Brother products?</strong><br>   Brother is known for producing reliable, well-built machines. With quality construction and thorough testing, Brother products are designed to provide dependable performance for years of regular use.</p> <p><strong>What makes Brother different from other brands?</strong><br>   The origin of Brother can be traced back over 100 years to 1908. Brother is known for dependable products designed with the user in mind, emphasizing quality, consistency, and practical features that support both everyday sewing and more advanced projects.</p> <p><strong>What does “Walmart Exclusive Product” mean?</strong><br>   A Walmart Exclusive Product means Walmart.com and Walmart stores are the only authorized sellers of this item. Other sellers listed on this page are not authorized to sell this product. This model also include enhanced features created exclusively for Walmart shoppers.</p></div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>Artspira App: With the Artspira App, you can design your next project on your mobile device. Draw your own embroidery patterns, access a variety of downloadable designs and cutting patterns, and wirelessly transfer them to your SE725 Walmart Exclusive sewing and embroidery machine for a seamless, on-the-go creative experience.</li>  <li>LCD Display: Enjoy easy, on-screen editing with the 3.2” LCD color display screen. This sharp, user-friendly display makes selecting and customizing your stitches and designs simple, providing a clear view of your work.</li>  <li>50 Free Embroidery Designs (2): Unlock 50 free embroidery designs (a Walmart Exclusive) by following simple steps in the Artspira App. After registering your machine and completing the setup, these designs will be available at the bottom of the home screen for your next project. Machine firmware update (1.51 or above) and Artspira mobile app download are required.</li>  <li>Generous Workspace: The 6.4\" x 4.0\" work area and 4\" x 4\" embroidery area provide ample space for sewing and embroidery, allowing you to work on various projects like children’s clothing, minor apparel repairs, and even home décor with ease.</li>  <li>Savvy Sewing: The SE725 Walmart Exclusive comes with 135 built-in embroidery designs, 10 built-in embroidery fonts, 103 built-in sewing stitches and 10 one-step auto-size buttonholes to handle all your sewing needs. The Advanced Needle Threading System makes threading easy and quick, reducing setup time so you can focus on your projects.</li>  <li>iBroidery Compatibility (3): Access a vast library of over 5,000 designs on the Brother iBroidery platform, offering you an endless supply of inspiration for your DIY projects.</li>  <li>Included Accessories: The SE725 includes a variety of helpful accessories to get you started: Embroidery Frame Set (medium) 10 cm (H) x 10 cm (W) (4” x 4”); Bobbins (2), Pre-wound Bobbins (3); Extra Spool Pin, Spool Net; Foot Controller, Zigzag Foot, Monogramming Foot, Overcasting Foot, Zipper Foot, Blind Stitch Foot, Buttonhole Foot, Button Fitting Foot; Seam Ripper, Scissors, Cleaning Brush, Eyelet Punch, Screwdriver; Spool Caps (S, M, L), Thread Spool Insert, Needle Set, Twin Needle, Embroidery Foot; Bobbin Case, Accessory Bag, Dust Cover, Operation Manual, Quick Reference Guide, Embroidery Design Guide</li>  <li>Disclaimers: &nbsp;(1) Wireless Connection Required; (2)Additional Download and wireless connection required. Compatibility may vary by device and operating system; (3) Additional Purchase Required.&nbsp;</li>  <li>Condition: New</li>  <li>Suggested User: Beginner to Experts&nbsp;</li> </ul></div>\n</div>"
  },
  {
    "id": "20740613076",
    "title": "Joyway 7 Piece Luggage Set PC Hardside Lightweight Suitcase with TSA Lock Spinner Wheels (18/20/24/28)",
    "brand": "Joyway",
    "handle": "joyway-7-piece-luggage-set-pc-hardside-lightweight-suitcase-with-tsa-lock-spinner-whe",
    "url": "/products/joyway-7-piece-luggage-set-pc-hardside-lightweight-suitcase-with-tsa-lock-spinner-whe",
    "category": "luggage",
    "price": "₹999.00",
    "comparePrice": "₹24,649.00",
    "badge": "",
    "rating": 4.2,
    "reviewsCount": 6233,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Joyway-7-Piece-Luggage-Set-PC-Hardside-Lightweight-Suitcase-with-TSA-Lock-Spinner-Wheels-18-20-24-28_8add2ced-7f60-49bc-864a-d4e56c845915.2aadb3a4f2097ab038cc2e57eb2e0594.jpeg",
    "localFallbackImage": "Image/walmart/20740613076/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Joyway-7-Piece-Luggage-Set-PC-Hardside-Lightweight-Suitcase-with-TSA-Lock-Spinner-Wheels-18-20-24-28_8add2ced-7f60-49bc-864a-d4e56c845915.2aadb3a4f2097ab038cc2e57eb2e0594.jpeg",
      "https://i5.walmartimages.com/asr/e5806956-0c6c-4466-9656-4d2c8fa2598a.927eeafe1f71e8b20c131ac588912ce8.jpeg",
      "https://i5.walmartimages.com/asr/08639aa2-c425-40d2-afe9-fac1583dfe7f.ee9fe8d8d859f6bb716c1acbd9208257.jpeg",
      "https://i5.walmartimages.com/asr/d45d7f2f-cdfe-410f-812f-9f5eb508f84a.e67211693cd153e588ab9c40994314c4.jpeg",
      "https://i5.walmartimages.com/asr/b62b3ce4-c781-46f3-9395-7f0380c0983b.77b9efde1c7176c39d822fd1bcb1edf3.jpeg",
      "https://i5.walmartimages.com/asr/e1982ce5-834a-4555-a7ca-1f89d1abe8b4.7a7363743611cf3ee9e64ada39d44902.jpeg",
      "https://i5.walmartimages.com/asr/f91c8273-54d3-4063-ab43-4c6462bc3e6d.cb56f9c02cb1a7384759b00e6c3dc299.jpeg",
      "https://i5.walmartimages.com/asr/d1655f36-f674-4416-a747-49d27ed7c913.dfa590026c43806829f96bac9d3ba0a3.jpeg",
      "https://i5.walmartimages.com/asr/753629c5-dad6-4960-820d-58123bcdb1de.7a8120774feab5400eee36e37426626f.jpeg",
      "https://i5.walmartimages.com/asr/44f1d9c0-b108-4b33-a877-6e9fb280d7fe.b385f3a52f72537d4b0465c7cdc99c52.jpeg"
    ],
    "specs": [
      {
        "name": "Bag/case feature",
        "value": "Airline-Approved"
      },
      {
        "name": "Is tsa-approved",
        "value": "Y"
      },
      {
        "name": "Luggage & luggage set type",
        "value": "Luggage Sets"
      },
      {
        "name": "Total count",
        "value": "7"
      },
      {
        "name": "Holding capacity",
        "value": "39 L, 64 L, 97 L"
      },
      {
        "name": "Color category",
        "value": "Blue"
      },
      {
        "name": "Luggage & luggage set style",
        "value": "Hardside"
      },
      {
        "name": "Locking mechanism",
        "value": "Combination Lock"
      },
      {
        "name": "Weight",
        "value": "25 lb"
      },
      {
        "name": "Carry-on size",
        "value": "Y"
      },
      {
        "name": "Fabric material name",
        "value": "Anti-crack ABS polycarbonate"
      },
      {
        "name": "Weather",
        "value": "All-Weather"
      },
      {
        "name": "Brand",
        "value": "Joyway"
      },
      {
        "name": "Expanded depth",
        "value": "50 cm"
      },
      {
        "name": "Luggage overall dimension length",
        "value": "29.92 in"
      },
      {
        "name": "Luggage overall dimension width",
        "value": "12.2 in"
      },
      {
        "name": "Luggage overall dimension depth",
        "value": "19.29 in"
      },
      {
        "name": "Fabric content",
        "value": "100% PC"
      },
      {
        "name": "Fastener type",
        "value": "Zipper"
      },
      {
        "name": "Luggage lock type",
        "value": "Combination Locks"
      },
      {
        "name": "Count per pack",
        "value": "7"
      },
      {
        "name": "Number of compartments",
        "value": "100"
      },
      {
        "name": "Number of pockets",
        "value": "7"
      },
      {
        "name": "Material",
        "value": "PC"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Travel with confidence using the Joyway 7-Piece Luggage Set, designed for travelers who want durability, organization, and modern style in one complete travel solution.  <br>  This all-in-one travel set includes durable hardshell suitcases plus three essential travel bags — a backpack, 7-in-1 storage bag, and travel duffel — giving you flexible packing options for different types of trips.  <br>  The suitcases are crafted from high-quality ABS+PC materials, offering a balance of lightweight construction and strong protection. The 360° spinner wheels and telescopic handle ensure effortless movement through airports, hotels, and city streets.  <br>  Additional travel bags make organizing your belongings simple, keeping electronics, clothing, and daily essentials within easy reach.  <br>  Whether you're heading out for a business trip, weekend getaway, or long vacation, the Joyway luggage set delivers convenience, durability, and style for every journey.  <br>  Should you require assistance with your purchase, please don't hesitate to reach out to us via Walmart.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>7 Piece Complete Travel Set：This travel luggage set includes multiple suitcases along with a 7-in-1 storage bag, travel duffel, and backpack, giving you everything you need for short trips, business travel, or long vacations.</li>  <li>Durable Hardshell Protection：The suitcases are made from durable ABS+PC hardshell material that is lightweight, impact-resistant, and designed to protect your belongings during travel.</li>  <li>Smooth 360° Spinner Wheels：Equipped with multi-directional spinner wheels and an adjustable telescopic handle, the luggage glides smoothly through airports, stations, and hotels with minimal effort.</li>  <li>Smart Organization &amp; Extra Storage：Multiple travel bags help you easily organize your belongings. Put electronics in the travel backpack, essentials in the travel bag, and extra clothing or travel items in the storage bag.</li>  <li>Modern Travel Style with Reinforced Protection：Featuring a sleek black finish and reinforced corner protection, this luggage set combines modern style with practical durability for frequent travelers.</li> </ul></div>\n</div>"
  },
  {
    "id": "1800498283",
    "title": "Monbebe Everyday Outings Wagon Stroller, Cobblestone Grey, Toddler, Unisex",
    "brand": "Monbebe",
    "handle": "monbebe-everyday-outings-wagon-stroller-cobblestone-grey-toddler-unisex",
    "url": "/products/monbebe-everyday-outings-wagon-stroller-cobblestone-grey-toddler-unisex",
    "category": "baby-kids",
    "price": "₹4,999.00",
    "comparePrice": "₹14,899.00",
    "badge": "",
    "rating": 4.4,
    "reviewsCount": 471,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/Monbebe-Everyday-Outings-Wagon-Stroller-Cobblestone-Grey-Toddler-Unisex_72df5aa7-1eb9-4e64-927d-af4e5bcd1702.ee10a1e238936989e859354df7efe557.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Monbebe-Everyday-Outings-Wagon-Stroller-Cobblestone-Grey-Toddler-Unisex_72df5aa7-1eb9-4e64-927d-af4e5bcd1702.ee10a1e238936989e859354df7efe557.jpeg",
      "https://i5.walmartimages.com/asr/0b1f208b-268e-4537-9177-2489a063dc91.cda54ffe1799d7dbb78587b8777a55e5.jpeg",
      "https://i5.walmartimages.com/asr/3c6babd0-bd45-4023-b293-704ffe71290a.874bc69a72de614beb623455e489a296.jpeg",
      "https://i5.walmartimages.com/asr/94fc217a-0671-4496-bc94-182de8118dea.2d5494d81915f5a33d85d5dd743e8a47.jpeg",
      "https://i5.walmartimages.com/asr/4fddd141-e95d-48c4-badf-80b985a8225b.6cc430c281395b62b244c7013297ed1c.jpeg",
      "https://i5.walmartimages.com/asr/b413a99e-562b-4c84-be74-d8e1f0e14a77.0a706023475743d4777e58be9ba9211a.jpeg",
      "https://i5.walmartimages.com/asr/8e72ba66-b1c3-4b49-a66d-d1ede2202321.4d34865dd0d8e1e8eadaaaf6c3170816.jpeg",
      "https://i5.walmartimages.com/asr/2fa56697-f59a-4670-8e20-1d7792fc7304.b2a90cced5f86c8bfd1fe302a5a96ffb.jpeg",
      "https://i5.walmartimages.com/asr/16d7830b-42fb-4894-aaa8-ddbea844c085.acca54ab68179460a5aa6267351f3024.jpeg",
      "https://i5.walmartimages.com/asr/b2c7d881-93ae-4f9c-b890-8731d591bc29.eb0e8991bb503dbf8f0ff0806bf8bee5.jpeg",
      "https://i5.walmartimages.com/asr/5932f49d-fe8e-4069-8509-d3048ec124fa.a97d65f8bcdf4d0fb49e6590af6d8b76.jpeg",
      "https://i5.walmartimages.com/asr/1717b9c4-ae22-45e2-8122-54bb10c00946.8382960635ce7ce481a14467d6e21b6c.jpeg"
    ],
    "specs": [
      {
        "name": "Age group",
        "value": "Toddler, Infant"
      },
      {
        "name": "Max Weight",
        "value": "120 lb"
      },
      {
        "name": "Weight",
        "value": "38.15 lb"
      },
      {
        "name": "Seat configuration",
        "value": "Tandem"
      },
      {
        "name": "Safety harness style",
        "value": "3-Point Harness"
      },
      {
        "name": "Stroller style",
        "value": "Wagon Strollers, All-Terrain Strollers"
      },
      {
        "name": "Features",
        "value": "Adjustable, Foldable, Lightweight, One Handed Fold, Side-by-Side, Single Recline, Storage, All-Terrain, Convertible"
      },
      {
        "name": "Brand",
        "value": "Monbebe"
      },
      {
        "name": "Product multifunction descriptor",
        "value": "Converts from push to pull mode"
      },
      {
        "name": "Color",
        "value": "Gray"
      },
      {
        "name": "Dimensions",
        "value": "23.00 x 11.00 x 29.75 in"
      },
      {
        "name": "Size descriptor",
        "value": "Oversized"
      },
      {
        "name": "Minimum weight",
        "value": "3 lb"
      },
      {
        "name": "Gender",
        "value": "Unisex"
      },
      {
        "name": "Pattern",
        "value": "Solid Print"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\"><p>Go wherever the path leads you with the Monbebe Everyday Outings Wagon Stroller, equipped with two extra-comfortable memory-foam seats.</p> <p>Parents will love the ease and maneuverability of our go-everywhere wagon, which features a 3-position telescoping handle that reverses for pushing or pulling, all-terrain wheels with rear suspension, and plenty of storage.</p> <p>Don’t want to take the baby out of their car seat? No problem. Just click your infant seat (not included) into the Monbebe Everyday Outings Wagon Stroller with the included adaptors.</p> <p>In between adventures, the Monbebe Everyday Outings Wagon Stroller easily folds up for compact, self-standing storage. Assembled weight 32.85 lbs.</p></div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>2 memory-foam seats with 3-point harnesses for extra comfort</li>  <li>All-terrain wheels with rear suspension and linked braking system</li>  <li>Easy compact fold for self-standing storage</li>  <li>Removable child tray with 2 cup holders</li>  <li>Removable parent storage bag with detachable wristlet</li>  <li>Footwell zips out for easy cleaning or up for optimal storage</li>  <li>Detachable storage basket can be used on either end</li>  <li>4 mesh pockets for maximum storage</li>  <li>Includes adaptors compatible with most Safety 1st® and Cosco® infant seats (infant seat not included)</li>  <li>Easily fits 2 kids and holds up to 120 lbs.</li>  <li>Wagon Stroller (Each)</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/2ff957d2-f398-45b5-82b2-ac020ee63943_video_merchant_manual.mp4",
        "poster": "https://i5.walmartimages.com/seo/Monbebe-Everyday-Outings-Wagon-Stroller-Cobblestone-Grey-Toddler-Unisex_72df5aa7-1eb9-4e64-927d-af4e5bcd1702.ee10a1e238936989e859354df7efe557.jpeg",
        "title": "Monbebe Everyday Outings Wagon Stroller"
      },
      {
        "url": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/1800498283_20261104034524870585_v2/1800498283-intro-video-high.mp4",
        "poster": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/1800498283_20261104034524870585_v2/1800498283-poster-1793764799.jpg",
        "title": "360° / Feature Video"
      }
    ]
  },
  {
    "id": "955360076",
    "title": "Baby Trend Lil' Snooze Deluxe II Nursery Center Playard with Napper, Changer, Full-Size Bassinet and Travel Bag, Forest Party Grey",
    "brand": "Baby Trend",
    "handle": "baby-trend-lil-snooze-deluxe-ii-nursery-center-playard-with-napper-changer-full-size-",
    "url": "/products/baby-trend-lil-snooze-deluxe-ii-nursery-center-playard-with-napper-changer-full-size-",
    "category": "baby-kids",
    "price": "₹3,299.00",
    "comparePrice": "₹8,499.00",
    "badge": "",
    "rating": 4.6,
    "reviewsCount": 4621,
    "stockStatus": "out-of-stock",
    "image": "https://i5.walmartimages.com/seo/Baby-Trend-Lil-Snooze-Deluxe-II-Nursery-Center-Playard-with-Napper-Changer-Full-Size-Bassinet-and-Travel-Bag-Forest-Party-Grey_afc111e3-1de1-4116-9de9-e779589d62a0.0904f0adb7de0684aa68a61f47b48ef9.jpeg",
    "localFallbackImage": "Image/walmart/955360076/main.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Baby-Trend-Lil-Snooze-Deluxe-II-Nursery-Center-Playard-with-Napper-Changer-Full-Size-Bassinet-and-Travel-Bag-Forest-Party-Grey_afc111e3-1de1-4116-9de9-e779589d62a0.0904f0adb7de0684aa68a61f47b48ef9.jpeg",
      "https://i5.walmartimages.com/asr/088b016f-53f0-4121-90c1-0c6f0ce206f9.273b4d3e71a455985d1d68772317bbed.jpeg",
      "https://i5.walmartimages.com/asr/03ed8187-fc43-4318-9401-c6877964a6fb.daa2a67267c491d8f38ba803a2cc1d36.jpeg",
      "https://i5.walmartimages.com/asr/7908a1d3-da77-4add-8e4a-9e6b5165b25b.1806b0c7f6f9ee0cf3c6e6c68a26568c.jpeg",
      "https://i5.walmartimages.com/asr/02893149-d708-493e-ac67-4e080fe29127.1d48c89dd2d48c8eda9f2ab7125f13d7.jpeg",
      "https://i5.walmartimages.com/asr/a99bddb9-ce4f-4bea-b167-2b20ba51a2c0.4016083f6fbe44412299c6f4d1202386.jpeg",
      "https://i5.walmartimages.com/asr/944e3851-1d99-41a1-a40e-be67ac78f4e2.d1298a872ade55875b845e9f8c8a4f09.jpeg",
      "https://i5.walmartimages.com/asr/a2a5b2e0-b7d1-4f5e-a82f-2bd8e4843e7c.a1d1503417f5612bd137d03c7cb1a28c.jpeg",
      "https://i5.walmartimages.com/asr/5acd28e6-5f1f-4511-9015-23d2bb150089.0f5863addb4c4ac1ea5970fb107cb696.jpeg",
      "https://i5.walmartimages.com/asr/c9188968-d900-4acc-a919-0dff228c7466.8eaf867caaea9d89c24994a2a1d5d8dc.jpeg",
      "https://i5.walmartimages.com/asr/e2450722-bbb0-462b-b481-39b50faa87b5.2e785d021d4f467a13c0af657cec01fc.jpeg",
      "https://i5.walmartimages.com/asr/74ca571b-d3da-4339-8c58-71616b132c80.e432e35f27ef942c42e514a131adcd3a.jpeg"
    ],
    "specs": [
      {
        "name": "Brand",
        "value": "Baby Trend"
      },
      {
        "name": "Items included",
        "value": "Bassinet, Playard, Changing Table"
      },
      {
        "name": "Number of panels",
        "value": "1"
      },
      {
        "name": "Color",
        "value": "Gray"
      },
      {
        "name": "Max load",
        "value": "30 lb"
      },
      {
        "name": "Weight",
        "value": "24.94 lb"
      },
      {
        "name": "Rec. use",
        "value": "Travel"
      },
      {
        "name": "Rec location",
        "value": "Indoor"
      },
      {
        "name": "Age group",
        "value": "Infant"
      },
      {
        "name": "Fabric content",
        "value": "100% Polyester"
      },
      {
        "name": "Care and maint",
        "value": "Fabric should only be wiped with mild soap. Do Not soak material, Do not use bleach."
      },
      {
        "name": "Fabric care",
        "value": "Fabric should only be wiped with mild soap. Do Not soak material, Do not use bleach."
      },
      {
        "name": "Fabric material name",
        "value": "Polyester"
      },
      {
        "name": "Size",
        "value": "Standard"
      },
      {
        "name": "Size descriptor",
        "value": "Large"
      },
      {
        "name": "Product multifunction descriptor",
        "value": "2-in-1"
      },
      {
        "name": "Theme",
        "value": "Lil' Snooze"
      },
      {
        "name": "Pattern",
        "value": "Whisper Grey"
      },
      {
        "name": "Product line",
        "value": "Lil Snooze Nursery Center"
      },
      {
        "name": "Model",
        "value": "PY86E18C"
      },
      {
        "name": "Color category",
        "value": "Multicolor"
      },
      {
        "name": "Gender",
        "value": "Unisex"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\">Baby Trend Lil Snooze Deluxe II Nursery Center Playard with Bassinet in Forest Party Grey provides a flexible setup for naps, changing, and activity time as your child grows. The removable zero-incline napper includes a canopy for coverage and 2 plush toys for awake-time engagement. A flip-away changing table and pocket keep diapering essentials close, then move aside when more room is needed. The removable full bassinet lets you adjust the setup as needs develop. A one-hand locking mechanism helps keep the unit in its set position during use. 2 large wheels with brakes support movement between rooms and help keep it in place when stationary. The compact fold fits into the included travel bag for transport between uses, and the bag keeps the folded unit together when packed. It transitions to a playtime center as your child grows.</div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>Zero-Incline Napper: Removable napper includes a canopy and two plush toys for awake-time play.</li>  <li>Flip-Away Changing Table: Keeps diaper changes convenient and moves aside when not needed.</li>  <li>Removable Full-Size Bassinet: Adjusts the playard setup as your child's needs change.</li>  <li>Easy Room-to-Room Movement: Two large wheels with brakes support mobility and stable placement.</li>  <li>Compact Fold: Folds for storage and fits into the included travel bag for transport.</li>  <li>One hand locking mechanism</li>  <li>Travel/storage tote bag</li>  <li>Mattress size: 39\"x 26\"</li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/955360076_20261101134633028453/955360076-intro-video-high.mp4",
        "poster": "https://3d.walmartimages.com/entities/offerings/interactiveMedia/955360076_20261101134633028453/955360076-poster-1793541550.jpg",
        "title": "360° / Feature Video"
      }
    ]
  },
  {
    "id": "16462214197",
    "title": "Xuanlur 12V Ride on Truck Car for Kids, 12V Kids Electric Car w/ Remote Control, 4 Wheel Suspension, Bluetooth, Power Display, 3.5 Mph Max Speed, Battery Powered Ride on Toys for Aged 3+(Pink)",
    "brand": "xuanlur",
    "handle": "xuanlur-12v-ride-on-truck-car-for-kids-12v-kids-electric-car-w-remote-control-4-wheel",
    "url": "/products/xuanlur-12v-ride-on-truck-car-for-kids-12v-kids-electric-car-w-remote-control-4-wheel",
    "category": "baby-kids",
    "price": "₹999.00",
    "comparePrice": "₹15,299.00",
    "badge": "",
    "rating": 4.3,
    "reviewsCount": 784,
    "stockStatus": "in-stock",
    "image": "https://i5.walmartimages.com/seo/Xuanlur-12V-Ride-Truck-Car-Kids-12V-Kids-Electric-Car-w-Remote-Control-4-Wheel-Suspension-Bluetooth-Power-Display-3-5-Mph-Max-Speed-Battery-Powered-R_d0bb420e-4338-408e-a912-75467e21b65b.4453aa336e0f21cf349da5d21b7b6ca3.jpeg",
    "images": [
      "https://i5.walmartimages.com/seo/Xuanlur-12V-Ride-Truck-Car-Kids-12V-Kids-Electric-Car-w-Remote-Control-4-Wheel-Suspension-Bluetooth-Power-Display-3-5-Mph-Max-Speed-Battery-Powered-R_d0bb420e-4338-408e-a912-75467e21b65b.4453aa336e0f21cf349da5d21b7b6ca3.jpeg",
      "https://i5.walmartimages.com/asr/2ad03005-4dcb-4639-84c8-6effb40b09c5.f7e0484e60b4f63827057b6af9ff9c4b.jpeg",
      "https://i5.walmartimages.com/asr/e695e0d1-2dd2-446f-9b31-c095c6c68a24.bab4d1bc7a6b30b08fcdc7d4ee4e24e8.jpeg",
      "https://i5.walmartimages.com/asr/3ad46467-64ba-48a7-920c-14ffe601d2d7.50d85a6d6382274f636d6ad07bafb67c.jpeg",
      "https://i5.walmartimages.com/asr/b4ee04cf-3c55-4f05-9368-971a17f87842.d16a715973b50a152ae66c2f499fb1b5.jpeg",
      "https://i5.walmartimages.com/asr/594a56c1-78bf-4390-8e6d-1b518e781857.dbbbd64785536ff34fe4c3c6d1495340.jpeg",
      "https://i5.walmartimages.com/asr/83ee046a-6a3f-4753-bfb4-194ff9d15c5f.6c9c3f0003eaeae9c58aeae26147ba9e.jpeg"
    ],
    "specs": [
      {
        "name": "Age range",
        "value": "3 - 8 Years"
      },
      {
        "name": "Max load",
        "value": "66.14 lb"
      },
      {
        "name": "Maximum speed",
        "value": "2 mph"
      },
      {
        "name": "Color",
        "value": "Pink"
      },
      {
        "name": "Battery capacity",
        "value": "4.5 Ah"
      },
      {
        "name": "Power type",
        "value": "Battery"
      },
      {
        "name": "Volts",
        "value": "12 V"
      },
      {
        "name": "Weight",
        "value": "24.03 lb"
      },
      {
        "name": "Seating capacity",
        "value": "1"
      },
      {
        "name": "Minimum recommended age",
        "value": "37 months"
      },
      {
        "name": "Brand",
        "value": "xuanlur"
      },
      {
        "name": "Has written warranty",
        "value": "No"
      },
      {
        "name": "Age group",
        "value": "Child"
      }
    ],
    "description": "<div class=\"walmart-product-description\" style=\"font-family: var(--font-body); color: #1e293b; line-height: 1.7;\">\n    <h3 style=\"font-family: var(--font-heading); font-size: 1.12rem; font-weight: 800; color: #0f172a; margin-bottom: 10px;\">About this item</h3><div style=\"margin-bottom: 16px; font-size: 0.94rem;\"><p>🚀 Give your little adventurer the gift of independence and excitement with the Xuanlur 12V Kids Ride on car! Designed for children aged 3 and up, this powerful electric truck combines rugged durability with modern entertainment features, ensuring every backyard journey is a memorable one. 🌳✨</p> <p><br></p> <p>📊 Specifications:</p> <p>🔋 Battery: 12V 4.5Ah Rechargeable</p> <p>⚡ Motor: 25W x 2 (Dual Drive)</p> <p>🏁 Speed Range: 0 - 3.11 MPH</p> <p>⚖️ Max Load Capacity: 66.14 lbs</p> <p>📏 Dimensions: 37.79\" (L) x 23.22\" (W) x 22.44\" (H)</p> <p>👧Target Age：Kids 3+ Years Old&nbsp;</p> <p>✅ Certifications: CPC, ASTM</p> <p>🌟 Special Features: Bluetooth, Microphone Jack, Power Display, 4-Wheel Suspension, LED Lights, Remote Control.</p> <p><br></p> <p>📦 What’s Included?</p> <p>🚜 1 x 12V Ride-on Truck</p> <p>🎮 1 x 2.4G Remote Control</p> <p>🔌 1 x Charger</p> <p>📖 1 x User Manual</p></div>\n    <h4 style=\"font-family: var(--font-heading); font-size: 1.02rem; font-weight: 700; color: #0f172a; margin-bottom: 8px;\">Product Details &amp; Key Features</h4><div class=\"walmart-feature-bullets\" style=\"font-size: 0.93rem;\"><ul>  <li>   <p>⚡ Dual Power: 2x25W motors &amp; 12V battery offer steady power and a safe 3.11 MPH top speed.</p>   <p>🛡️ Safety First: Parent remote control &amp; 4-wheel shock absorption for a smooth, secure ride.</p>   <p>🎵 Tech Fun: Bluetooth, music, and a karaoke mic port keep the backyard party moving!</p>   <p>💡 Real Drive: LED lights, realistic dashboard, and volume control for an authentic feel.</p>   <p>✅ Certified: Durable build meeting CPC &amp; ASTM safety standards for long-lasting play.</p></li>  <li>   <p>【Dual Driving Modes for Kids】 🎮</p>   <p>This versatile battery car caters to different age groups with two driving modes. Younger children can cruise at three adjustable speeds controlled by parents via remote, featuring an emergency brake for extra safety. Older kids can drive independently using the foot pedal, choosing between high and low speeds for a secure, fun experience! 🏠✨</p>   <p>【Advanced Four-Wheel Shock Absorption】 🏎️</p>   <p>This 12V ride-on truck features an advanced four-wheel shock absorption system that minimizes vibrations, providing a smooth and comfortable experience. With a safe speed range of 0-3.11 MPH, kids can enjoy a pleasant journey across backyard grass or flat play areas with ease. 🌳🔋</p>   <p>【Enhanced Dual Motor Power】 ⚡</p>   <p>Equipped with dual 25W motors, this electric truck's dual-drive system delivers reliable performance, enabling kids to enjoy their playtime effortlessly. This powerful setup enhances the excitement of movement, encouraging little ones to confidently explore and discover within a safe environment. 🛠️💪</p>   <p>【Engaging Entertainment System】 🎵</p>   <p>This toy car features a built-in entertainment system with educational content, stories, and music. With Bluetooth functionality, kids can play their favorite tunes while they cruise. The multimedia options blend fun and learning, making every play session interactive and enjoyable! 🎤📚</p>   <p>【Durable and Safe Design】 ✅</p>   <p>Measuring 37.79\"L x 23.22\"W x 22.44\"H, this premium ride-on is perfect for indoor and outdoor yard play. It includes a safety belt and stable construction, supporting up to 66.14 lbs. It’s an ideal Christmas or birthday gift for children, offering long-lasting reliability and endless smiles! 🎁🎈</p></li>  <li>   <p><strong>How to maintain the battery:</strong></p>   <p>When charging for the first time, make sure it has been fully charged for 8-12 hours to ensure performance and battery life.</p>   <p>Normal charging time should not exceed 18 hours to avoid damage.</p>   <p>When the power is low, please charge it in time to maintain the battery life. Please do not wait for the battery to run out before charging it.</p>   <p>It is recommended to charge the battery every 1 month or so to prevent excessive discharge.</p></li> </ul></div>\n</div>",
    "videos": [
      {
        "url": "https://i5-richmedia.walmartimages.com/asr-rm/fbfca938-4ab4-44ce-8513-ec53032642ef_video_testsuccessvideo.mp4",
        "poster": "https://i5-richmedia.walmartimages.com/asr-rm/2c863863-4901-424c-8563-5b4c756f3341_video_testsuccessvideo.jpg",
        "title": "12V Ride on Electric Truck Car -1208"
      }
    ]
  }
];

const CURRENT_PRODUCTS_VERSION = 'v327_inr_18';

function dbInit() {
    const cachedVersion = localStorage.getItem('ikko_products_version');
    if (!localStorage.getItem('ikko_products') || cachedVersion !== CURRENT_PRODUCTS_VERSION) {
        localStorage.setItem('ikko_products', JSON.stringify(INITIAL_PRODUCTS));
        localStorage.setItem('ikko_products_version', CURRENT_PRODUCTS_VERSION);
    }
    if (!localStorage.getItem('ikko_orders')) {
        localStorage.setItem('ikko_orders', JSON.stringify([]));
    }
    if (!localStorage.getItem('ikko_settings')) {
        localStorage.setItem('ikko_settings', JSON.stringify({
            sabpaisaEnabled: true,
            firebaseEnabled: true
        }));
    }
}

// Global settings loading promise
window.settingsLoadingPromise = loadGlobalSettings();

async function loadGlobalSettings() {
    try {
        const res = await fetch('/settings.json?v=' + Date.now());
        if (res.ok) {
            const globalSettings = await res.json();
            const localSettings = JSON.parse(localStorage.getItem('ikko_settings')) || {};

            // Keep server SabPaisa & Firebase config authoritative
            const mergedSettings = { ...localSettings, ...globalSettings };
            localStorage.setItem('ikko_settings', JSON.stringify(mergedSettings));

            if (mergedSettings.firebaseEnabled && mergedSettings.firebaseConfig) {
                const dbPromise = initFirebaseWithSettings(mergedSettings);
                if (dbPromise) await dbPromise;
            }
        }
    } catch (e) {
        console.warn('Failed to load global settings from server:', e);
    }
}

function getSettings() {
    dbInit();
    let settings = {};
    try {
        settings = JSON.parse(localStorage.getItem('ikko_settings')) || {};
    } catch (e) {}
    if (settings.sabpaisaEnabled === undefined) settings.sabpaisaEnabled = true;
    return settings;
}

async function saveSettings(settings) {
    localStorage.setItem('ikko_settings', JSON.stringify(settings));
    const db = await initFirebase();
    if (db) {
        try {
            await db.collection('settings').doc('global').set(cleanUndefinedFields(settings), { merge: true });
        } catch (e) {
            console.error('Failed to save settings to Firestore:', e);
        }
    }
}

// Firebase Dynamic Loader & Global Instance State
let firebaseDB = null;
let firebaseInitialized = false;

function initFirebaseWithSettings(settings) {
    if (firebaseInitialized) return firebaseDB;
    if (!settings || !settings.firebaseEnabled || !settings.firebaseConfig) {
        return null;
    }

    try {
        let config = settings.firebaseConfig;
        if (typeof config === 'string') {
            try { config = JSON.parse(config); } catch (err) { return null; }
        }
        if (!config || !config.apiKey || !config.projectId) return null;

        const loadScript = (src) => {
            return new Promise((resolve, reject) => {
                if (document.querySelector(`script[src="${src}"]`)) {
                    resolve();
                    return;
                }
                const s = document.createElement('script');
                s.src = src;
                s.onload = resolve;
                s.onerror = reject;
                document.head.appendChild(s);
            });
        };

        return (async () => {
            await loadScript('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
            await loadScript('https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore-compat.js');

            if (window.firebase) {
                const app = !window.firebase.apps.length
                    ? window.firebase.initializeApp(config)
                    : window.firebase.app();
                firebaseDB = window.firebase.firestore(app);
                firebaseInitialized = true;
                return firebaseDB;
            }
            return null;
        })();
    } catch (e) {
        console.error('Error initializing Firebase:', e);
    }
    return null;
}

async function initFirebase() {
    if (firebaseInitialized) return firebaseDB;
    if (window.settingsLoadingPromise) {
        try { await window.settingsLoadingPromise; } catch (e) {}
    }
    const settings = getSettings();
    const dbPromise = initFirebaseWithSettings(settings);
    return dbPromise ? await dbPromise : null;
}

function cleanUndefinedFields(obj) {
    if (obj === null || obj === undefined) return null;
    if (Array.isArray(obj)) {
        return obj.map(item => cleanUndefinedFields(item)).filter(item => item !== undefined);
    }
    if (typeof obj === 'object') {
        const cleaned = {};
        for (const key in obj) {
            const val = obj[key];
            if (val !== undefined) {
                const cleanedVal = cleanUndefinedFields(val);
                if (cleanedVal !== undefined) cleaned[key] = cleanedVal;
            }
        }
        return cleaned;
    }
    return obj;
}

let productsSyncPromise = null;

async function syncProductsBackground(forceSync = false) {
    if (productsSyncPromise) return productsSyncPromise;

    productsSyncPromise = (async () => {
        dbInit();

        // Check Firestore only if catalogSchemaVersion matches CURRENT_PRODUCTS_VERSION
        // so legacy Firestore product chunks never overwrite the new 18-product INR storefront
        try {
            const db = await Promise.race([
                initFirebase(),
                new Promise((_, reject) => setTimeout(() => reject('timeout'), 1500))
            ]);
            if (db) {
                const settingsDoc = await db.collection('settings').doc('global').get();
                if (settingsDoc.exists && settingsDoc.data().catalogSchemaVersion === CURRENT_PRODUCTS_VERSION) {
                    const serverTimestamp = settingsDoc.data().productsLastUpdated || 0;
                    const localTimestamp = parseInt(localStorage.getItem('ikko_products_last_updated') || '0');
                    const cachedProducts = localStorage.getItem('ikko_products');
                    if (!forceSync && serverTimestamp && localTimestamp >= serverTimestamp && cachedProducts) {
                        const parsed = JSON.parse(cachedProducts);
                        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
                    }
                    const snapshot = await db.collection('products_chunks').get();
                    if (!snapshot.empty) {
                        const chunks = [];
                        snapshot.forEach(doc => chunks.push({ index: parseInt(doc.id) || 0, products: doc.data().products || [] }));
                        chunks.sort((a, b) => a.index - b.index);
                        const fsProducts = [];
                        chunks.forEach(c => fsProducts.push(...c.products));
                        if (fsProducts.length > 0) {
                            const oldStr = localStorage.getItem('ikko_products');
                            const newStr = JSON.stringify(fsProducts);
                            localStorage.setItem('ikko_products', newStr);
                            localStorage.setItem('ikko_products_version', CURRENT_PRODUCTS_VERSION);
                            if (serverTimestamp) localStorage.setItem('ikko_products_last_updated', String(serverTimestamp));
                            if (oldStr !== newStr) {
                                window.dispatchEvent(new CustomEvent('products-synced', { detail: fsProducts }));
                            }
                            return fsProducts;
                        }
                    }
                }
            }
        } catch (e) {
            // Fall through cleanly to local products.json
        }

        // Authoritative static catalog from /products.json
        let products = [];
        try {
            const res = await fetch('/products.json?v=' + CURRENT_PRODUCTS_VERSION);
            if (res.ok) {
                products = await res.json();
            }
        } catch (e) {
            products = [...INITIAL_PRODUCTS];
        }

        if (!Array.isArray(products) || products.length === 0) {
            products = [...INITIAL_PRODUCTS];
        }

        const oldProductsStr = localStorage.getItem('ikko_products');
        const newProductsStr = JSON.stringify(products);
        localStorage.setItem('ikko_products', newProductsStr);
        localStorage.setItem('ikko_products_version', CURRENT_PRODUCTS_VERSION);
        if (oldProductsStr !== newProductsStr) {
            window.dispatchEvent(new CustomEvent('products-synced', { detail: products }));
        }
        return products;
    })();

    const result = await productsSyncPromise;
    productsSyncPromise = null;
    return result;
}

async function getProducts(forceSync = false) {
    dbInit();
    const cachedVersion = localStorage.getItem('ikko_products_version');
    const cached = localStorage.getItem('ikko_products');
    const alreadySynced = sessionStorage.getItem('ikko_products_synced');

    if (cachedVersion !== CURRENT_PRODUCTS_VERSION) {
        localStorage.setItem('ikko_products', JSON.stringify(INITIAL_PRODUCTS));
        localStorage.setItem('ikko_products_version', CURRENT_PRODUCTS_VERSION);
        return [...INITIAL_PRODUCTS];
    }

    if (cached && !forceSync) {
        try {
            const products = JSON.parse(cached);
            if (Array.isArray(products) && products.length > 0) {
                if (!alreadySynced) {
                    sessionStorage.setItem('ikko_products_synced', 'true');
                    syncProductsBackground(false).catch(() => {});
                }
                return products;
            }
        } catch (e) {}
    }

    sessionStorage.setItem('ikko_products_synced', 'true');
    const synced = await syncProductsBackground(forceSync);
    return (Array.isArray(synced) && synced.length > 0) ? synced : [...INITIAL_PRODUCTS];
}

async function saveProducts(products, changedProduct = null) {
    localStorage.setItem('ikko_products', JSON.stringify(products));
    localStorage.setItem('ikko_products_version', CURRENT_PRODUCTS_VERSION);

    const db = await initFirebase();
    if (db) {
        try {
            const CHUNK_SIZE = 20;
            const newChunkCount = Math.ceil(products.length / CHUNK_SIZE);

            for (let i = 0; i < products.length; i += CHUNK_SIZE) {
                const chunk = products.slice(i, i + CHUNK_SIZE);
                const chunkIdx = Math.floor(i / CHUNK_SIZE);
                await db.collection('products_chunks').doc(String(chunkIdx)).set({ products: cleanUndefinedFields(chunk) });
            }

            const snapshot = await db.collection('products_chunks').get();
            snapshot.forEach(doc => {
                const idx = parseInt(doc.id);
                if (idx >= newChunkCount) {
                    db.collection('products_chunks').doc(doc.id).delete().catch(() => {});
                }
            });

            const updateTimestamp = Date.now();
            await db.collection('settings').doc('global').set({
                productsLastUpdated: updateTimestamp,
                catalogSchemaVersion: CURRENT_PRODUCTS_VERSION
            }, { merge: true });
            localStorage.setItem('ikko_products_last_updated', String(updateTimestamp));

            if (changedProduct) {
                db.collection('products').doc(String(changedProduct.id)).set(cleanUndefinedFields(changedProduct)).catch(() => {});
            }
        } catch (e) {
            console.error('Failed to save products to Firestore:', e);
            throw new Error('Firestore Database Write Failed: ' + e.message);
        }
    }
}

async function deleteProduct(productId) {
    let products = await getProducts();
    products = products.filter(p => String(p.id) !== String(productId));
    await saveProducts(products);
    const db = await initFirebase();
    if (db) {
        db.collection('products').doc(String(productId)).delete().catch(() => {});
    }
}

// Order Management Helpers (Preserving SabPaisa server + Firestore sync)
function getOrders() {
    dbInit();
    try {
        return JSON.parse(localStorage.getItem('ikko_orders')) || [];
    } catch (e) {
        return [];
    }
}

async function saveOrder(order) {
    const orders = getOrders();
    const idx = orders.findIndex(o => o.id === order.id);
    if (idx !== -1) {
        orders[idx] = { ...orders[idx], ...order };
    } else {
        orders.push(order);
    }
    localStorage.setItem('ikko_orders', JSON.stringify(orders));

    // Sync to Server Backend Database (non-blocking)
    try {
        fetch('/api/admin-orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(order)
        }).catch(err => console.error('Server order sync error:', err));
    } catch (e) {}

    // Sync to Firestore (non-blocking background task with timeout race)
    (async () => {
        try {
            const db = await Promise.race([
                initFirebase(),
                new Promise((_, reject) => setTimeout(() => reject('timeout'), 1500))
            ]);
            if (db) {
                await db.collection('orders').doc(order.id).set(cleanUndefinedFields(order), { merge: true });
            }
        } catch (e) {
            console.warn('Firestore background save warning:', e);
        }
    })();
}

async function updateOrderStatusInDb(orderId, newStatus) {
    const orders = getOrders();
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex !== -1) {
        orders[orderIndex].status = newStatus;
        localStorage.setItem('ikko_orders', JSON.stringify(orders));
    }
    try {
        const db = await initFirebase();
        if (db) {
            await db.collection('orders').doc(orderId).update({ status: newStatus });
        }
    } catch (e) {
        console.error('Failed to update order status in Firestore:', e);
    }
}

window.subscribeToFirestoreOrders = function(callback) {
    initFirebase().then(db => {
        if (db) {
            return db.collection('orders').onSnapshot(snapshot => {
                const orders = [];
                snapshot.forEach(doc => orders.push(doc.data()));
                callback(orders);
            }, err => {
                console.error('Firestore orders subscription error:', err);
                callback(null);
            });
        } else {
            callback(null);
        }
    }).catch(() => callback(null));
};

// Cart State Management Helpers (INR normalized)
function getCart() {
    let cart = [];
    try {
        cart = JSON.parse(localStorage.getItem('ikko_cart')) || [];
    } catch (e) {
        cart = [];
    }
    let changed = false;
    const byId = new Map(INITIAL_PRODUCTS.map(p => [String(p.id), p]));
    const normalized = cart.map(item => {
        if (!item) return null;
        const catalogItem = byId.get(String(item.id));
        if (catalogItem && catalogItem.stockStatus === 'out-of-stock') {
            changed = true;
            return null;
        }
        if (catalogItem && (String(item.price || '').includes('$') || item.price !== catalogItem.price)) {
            changed = true;
            return {
                ...item,
                title: catalogItem.title,
                price: catalogItem.price,
                comparePrice: catalogItem.comparePrice,
                image: catalogItem.image
            };
        }
        return item;
    }).filter(Boolean);

    if (changed) {
        localStorage.setItem('ikko_cart', JSON.stringify(normalized));
    }
    return normalized;
}

function saveCart(cart) {
    localStorage.setItem('ikko_cart', JSON.stringify(cart));
    updateCartUI();
}

async function addToCart(productId, qty = 1) {
    const cart = getCart();
    let products = [];
    try { products = await getProducts(); } catch (e) {}

    let product = Array.isArray(products) ? products.find(p => String(p.id) === String(productId)) : null;
    if (!product) {
        product = INITIAL_PRODUCTS.find(p => String(p.id) === String(productId));
    }
    if (!product || product.stockStatus === 'out-of-stock') return;

    const existingItem = cart.find(item => String(item.id) === String(productId));
    if (existingItem) {
        existingItem.qty += qty;
    } else {
        cart.push({
            id: product.id,
            title: product.title,
            price: product.price,
            comparePrice: product.comparePrice,
            image: product.image,
            qty: qty
        });
    }

    // Meta Pixel AddToCart Event (INR)
    try {
        if (typeof fbq === 'function') {
            const priceVal = parsePrice(product.price) || 999;
            fbq('track', 'AddToCart', {
                content_ids: [String(product.id)],
                content_name: product.title,
                content_type: 'product',
                value: priceVal,
                currency: 'INR'
            });
        }
    } catch (e) {}

    saveCart(cart);
    openCartDrawer();
}

function removeFromCart(productId) {
    let cart = getCart();
    cart = cart.filter(item => String(item.id) !== String(productId));
    saveCart(cart);
}

function updateCartQty(productId, qty) {
    const cart = getCart();
    const item = cart.find(item => String(item.id) === String(productId));
    if (item) {
        item.qty = parseInt(qty) || 1;
        if (item.qty <= 0) {
            removeFromCart(productId);
            return;
        }
    }
    saveCart(cart);
}

function clearCart() {
    saveCart([]);
}

function getCartPricingBreakdown(cartOverride) {
    const cart = Array.isArray(cartOverride) ? cartOverride : getCart();
    const unitPrices = [];
    let rawSubtotal = 0;
    let compareSubtotal = 0;
    let totalQty = 0;

    cart.forEach(item => {
        const qty = Math.max(0, parseInt(item.qty) || 0);
        const unitPrice = parsePrice(item.price);
        const unitCompare = parsePrice(item.comparePrice || item.price);
        rawSubtotal += unitPrice * qty;
        compareSubtotal += unitCompare * qty;
        totalQty += qty;
        for (let i = 0; i < qty; i++) {
            if (unitPrice > 0) unitPrices.push(unitPrice);
        }
    });

    unitPrices.sort((a, b) => a - b);
    const freeCount = Math.floor(totalQty / 3);
    let buy2Get1Discount = 0;
    for (let i = 0; i < freeCount && i < unitPrices.length; i++) {
        buy2Get1Discount += unitPrices[i];
    }

    rawSubtotal = Number(rawSubtotal.toFixed(2));
    compareSubtotal = Number(compareSubtotal.toFixed(2));
    buy2Get1Discount = Number(buy2Get1Discount.toFixed(2));
    const finalTotal = Number(Math.max(0, rawSubtotal - buy2Get1Discount).toFixed(2));
    const catalogSavings = Number(Math.max(0, compareSubtotal - rawSubtotal).toFixed(2));
    const neededForOffer = totalQty < 3 ? (3 - totalQty) : (3 - (totalQty % 3)) % 3;

    return {
        rawSubtotal,
        compareSubtotal,
        catalogSavings,
        totalQty,
        freeCount,
        buy2Get1Discount,
        finalTotal,
        neededForOffer
    };
}

function getCartTotal() {
    return getCartPricingBreakdown().finalTotal;
}

function getCartCount() {
    const cart = getCart();
    return cart.reduce((count, item) => count + item.qty, 0);
}

// Formatting utilities (Site-wide INR ₹)
function formatPrice(num) {
    const val = Number(num) || 0;
    return '₹' + val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parsePrice(priceStr) {
    if (typeof priceStr === 'number') return isNaN(priceStr) ? 0 : priceStr;
    if (!priceStr) return 0;
    const cleaned = String(priceStr).replace(/[^\d.]/g, '').replace(/^\./, '');
    const val = parseFloat(cleaned);
    return isNaN(val) ? 0 : val;
}

function renderCardPaymentOffers(priceVal) {
    const priceNum = typeof priceVal === 'number' ? priceVal : parsePrice(priceVal);
    if (!priceNum || priceNum <= 0) return '';
    const booking30 = Number((priceNum * 0.30).toFixed(2));
    const cod70 = Number((priceNum - booking30).toFixed(2));
    const discount10 = Number((priceNum * 0.10).toFixed(2));
    const fullPay90 = Number((priceNum - discount10).toFixed(2));
    return `
        <div class="card-pay-offers">
            <div class="card-offer-pill cod-pill">
                <div class="card-offer-top">
                    <span>💵 30% Booking</span>
                    <strong>${formatPrice(booking30)}</strong>
                </div>
                <div class="card-offer-sub">Remaining ${formatPrice(cod70)} on COD</div>
            </div>
            <div class="card-offer-pill full-pill">
                <div class="card-offer-top">
                    <span>🔥 Full Pay (-10%)</span>
                    <strong>${formatPrice(fullPay90)}</strong>
                </div>
                <div class="card-offer-sub">Instant ${formatPrice(discount10)} OFF</div>
            </div>
        </div>
    `;
}
window.renderCardPaymentOffers = renderCardPaymentOffers;

// Header and Footer Rendering (Matching ikkodigital.shop design in INR + SabPaisa)
function renderHeader() {
    const headerPlaceholder = document.getElementById('header-placeholder');
    if (!headerPlaceholder) return;

    const cartCount = getCartCount();
    let customer = null;
    try { customer = JSON.parse(localStorage.getItem('ikko_customer')); } catch (e) {}
    const firstName = customer && customer.name ? customer.name.trim().split(/\s+/)[0] : '';
    const accountText = firstName ? firstName : (customer ? 'My Account' : 'Account');

    headerPlaceholder.innerHTML = `
        <div class="announcement-bar modern-announcement">
            <div class="announcement-bar__text">
                <span>⚡ Free Express Shipping Across India</span>
                <span class="ann-sep">•</span>
                <span>🎁 BUY 2 GET 1 FREE Offer Live</span>
                <span class="ann-sep hide-sm">•</span>
                <span class="hide-sm">💳 UPI, Cards &amp; NetBanking Accepted</span>
            </div>
        </div>
        <header class="main-header modern-header">
            <div class="header-container">
                <a href="index.html" class="logo-link modern-logo">
                    <span class="logo-mark">I</span>
                    <span class="logo-wordmark">IKKO<span>DIGITAL</span></span>
                </a>

                <div class="search-bar-container">
                    <form action="index.html" method="GET" class="search-form modern-search" onsubmit="event.preventDefault();">
                        <input type="text" id="header-search" placeholder="Search Apple, TCL TV, Luggage, Laptops, Home..." autocomplete="off">
                        <button type="submit" class="search-btn" aria-label="Search">
                            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.2" fill="none"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                        </button>
                    </form>
                    <div id="search-results-dropdown" class="search-results-dropdown"></div>
                </div>

                <div class="header-actions">
                    <a href="account.html" class="header-pill-link" title="My Orders & Account" style="position: relative;">
                        <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                        <span class="hide-xs">${accountText}</span>
                    </a>
                    <button class="header-action-btn cart-toggle-btn modern-cart-btn" onclick="openCartDrawer()" title="View Cart">
                        <div class="cart-icon-wrapper">
                            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
                            <span class="cart-badge" id="cart-badge-count">${cartCount}</span>
                        </div>
                        <span class="hide-xs cart-btn-label">Cart</span>
                    </button>
                </div>
            </div>
        </header>
        <nav class="lower-nav modern-lower-nav">
            <div class="lower-nav-container">
                <a href="index.html" class="nav-item">Home</a>
                <a href="collections.html?type=all" class="nav-item">Shop All</a>
                <a href="collections.html?type=computers" class="nav-item">Laptops &amp; Apple</a>
                <a href="collections.html?type=tv-audio" class="nav-item">TVs &amp; Audio</a>
                <a href="collections.html?type=home" class="nav-item">Home &amp; Security</a>
                <a href="collections.html?type=luggage" class="nav-item">Luggage &amp; Travel</a>
                <a href="collections.html?type=baby-kids" class="nav-item">Baby &amp; Kids</a>
                <a href="about-us.html" class="nav-item">About Us</a>
            </div>
        </nav>
    `;

    const searchInput = document.getElementById('header-search');
    const searchDropdown = document.getElementById('search-results-dropdown');

    if (searchInput && searchDropdown) {
        searchInput.addEventListener('input', async (e) => {
            const query = e.target.value.trim().toLowerCase();
            if (query.length < 2) {
                searchDropdown.style.display = 'none';
                return;
            }

            const products = (await getProducts()).filter(p => p.stockStatus !== 'out-of-stock');
            const matches = products.filter(p => p.title.toLowerCase().includes(query) || (p.brand && p.brand.toLowerCase().includes(query))).slice(0, 5);

            if (matches.length === 0) {
                searchDropdown.innerHTML = '<div class="search-no-results">No products found</div>';
            } else {
                searchDropdown.innerHTML = matches.map(p => `
                    <a href="product.html?id=${p.id}" class="search-result-item">
                        <img src="${p.image}" alt="${p.title}" ${p.localFallbackImage ? `onerror="this.onerror=null;this.src='${p.localFallbackImage}'"` : ''}>
                        <div class="search-result-info">
                            <span class="search-result-title">${p.title}</span>
                            <div class="search-result-prices">
                                <span class="search-result-sale">${p.price}</span>
                                ${p.comparePrice ? `<span class="search-result-compare">${p.comparePrice}</span>` : ''}
                            </div>
                        </div>
                    </a>
                `).join('');
            }
            searchDropdown.style.display = 'block';
        });

        document.addEventListener('click', (e) => {
            if (!searchInput.contains(e.target) && !searchDropdown.contains(e.target)) {
                searchDropdown.style.display = 'none';
            }
        });
    }
}

function renderFooter() {
    const footerPlaceholder = document.getElementById('footer-placeholder');
    if (!footerPlaceholder) return;

    footerPlaceholder.innerHTML = `
        <footer class="main-footer modern-footer">
            <div class="footer-container">
                <div class="footer-col footer-about">
                    <div class="footer-brand-row">
                        <span class="logo-mark small">I</span>
                        <h3>IKKO DIGITAL</h3>
                    </div>
                    <p>Your trusted online marketplace in India for top-rated tech, smart TVs, home appliances, travel luggage, and family essentials — with free express shipping, instant UPI/Card checkout, and BUY 2 GET 1 FREE offers.</p>
                    <div class="footer-crypto-pills">
                        <span>UPI / Paytm / PhonePe</span>
                        <span>Cards &amp; NetBanking</span>
                        <span>🎁 BUY 2 GET 1 FREE</span>
                    </div>
                </div>
                <div class="footer-col">
                    <h3>Shop Categories</h3>
                    <ul>
                        <li><a href="collections.html?type=all">All Products</a></li>
                        <li><a href="collections.html?type=computers">Laptops &amp; Apple</a></li>
                        <li><a href="collections.html?type=tv-audio">TVs &amp; Audio</a></li>
                        <li><a href="collections.html?type=home">Home &amp; Security</a></li>
                        <li><a href="collections.html?type=luggage">Luggage &amp; Travel</a></li>
                        <li><a href="collections.html?type=baby-kids">Baby &amp; Kids</a></li>
                    </ul>
                </div>
                <div class="footer-col">
                    <h3>Customer Care</h3>
                    <ul>
                        <li><a href="about-us.html">About Us</a></li>
                        <li><a href="shipping-policy.html">Shipping Policy</a></li>
                        <li><a href="refund-policy.html">Refund &amp; Return Policy</a></li>
                        <li><a href="privacy-policy.html">Privacy Policy</a></li>
                        <li><a href="terms-of-service.html">Terms of Service</a></li>
                        <li><a href="contact-information.html">Contact Us</a></li>
                    </ul>
                </div>
                <div class="footer-col footer-newsletter">
                    <h3>Exclusive Drops &amp; Deals</h3>
                    <p>Join 15,000+ shoppers across India for weekly flash deals, restock alerts, and BUY 2 GET 1 FREE offers.</p>
                    <form onsubmit="event.preventDefault(); alert('Thank you for subscribing to IKKO DIGITAL!'); this.reset();" class="newsletter-form">
                        <input type="email" placeholder="Enter your email address" required>
                        <button type="submit">Subscribe</button>
                    </form>
                    <div class="footer-support-note">
                        Support: <a href="mailto:support@ikkodigital.com">support@ikkodigital.com</a>
                    </div>
                </div>
            </div>
            <div class="footer-bottom">
                <p>&copy; 2026 IKKO DIGITAL. All rights reserved. Prices in INR (₹).</p>
                <div class="footer-bottom-links">
                    <a href="privacy-policy.html">Privacy</a>
                    <a href="terms-of-service.html">Terms</a>
                    <a href="account.html">Track Order</a>
                </div>
            </div>
        </footer>
    `;
}

// Cart Drawer Renderer
function renderCartDrawer() {
    let drawer = document.getElementById('cart-drawer-element');
    if (!drawer) {
        drawer = document.createElement('div');
        drawer.id = 'cart-drawer-element';
        drawer.className = 'cart-drawer-wrapper';
        document.body.appendChild(drawer);
    }

    const cart = getCart();
    const pricing = getCartPricingBreakdown(cart);
    const count = getCartCount();

    const offerBannerHtml = pricing.freeCount > 0
        ? `<div style="margin: 0 0 12px 0; padding: 10px 12px; border-radius: 10px; background: #ecfdf5; border: 1.5px dashed #10b981; color: #065f46; font-size: 0.8rem; font-weight: 700; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <span>🎉 <b>BUY 2 GET 1 FREE</b> Applied! (${pricing.freeCount} ${pricing.freeCount === 1 ? 'Item' : 'Items'} FREE)</span>
                <span style="white-space: nowrap; color: #059669; font-weight: 800;">-${formatPrice(pricing.buy2Get1Discount)}</span>
           </div>`
        : `<div style="margin: 0 0 12px 0; padding: 10px 12px; border-radius: 10px; background: #fff7ed; border: 1.5px dashed #f59e0b; color: #92400e; font-size: 0.8rem; font-weight: 700; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <span>🎁 Add <b>${3 - pricing.totalQty} more ${3 - pricing.totalQty === 1 ? 'item' : 'items'}</b> for <b>BUY 2 GET 1 FREE</b></span>
                <span>🔥</span>
           </div>`;

    drawer.innerHTML = `
        <div class="cart-drawer-overlay" onclick="closeCartDrawer()"></div>
        <div class="cart-drawer">
            <div class="cart-drawer-header">
                <h2>Shopping Cart (${count})</h2>
                <button class="cart-close-btn" onclick="closeCartDrawer()">&times;</button>
            </div>

            <div class="cart-drawer-body">
                ${cart.length === 0 ? `
                    <div class="empty-cart-view">
                        <svg viewBox="0 0 24 24" width="60" height="60" stroke="#a0aec0" stroke-width="1.5" fill="none"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
                        <p>Your cart is empty</p>
                        <button class="continue-shopping-btn" onclick="closeCartDrawer()">Start Shopping</button>
                    </div>
                ` : `
                    ${offerBannerHtml}
                    <div class="cart-items-list">
                        ${cart.map(item => `
                            <div class="cart-item">
                                <div class="cart-item-img">
                                    <img src="${item.image}" alt="${item.title}">
                                </div>
                                <div class="cart-item-details">
                                    <a href="product.html?id=${item.id}" class="cart-item-title">${item.title}</a>
                                    <div class="cart-item-prices">
                                        <span class="cart-item-price">${item.price}</span>
                                        ${item.comparePrice ? `<span class="cart-item-compare">${item.comparePrice}</span>` : ''}
                                    </div>
                                    <div class="cart-item-actions">
                                        <div class="qty-selector">
                                            <button onclick="updateCartQty('${item.id}', ${item.qty - 1})">-</button>
                                            <input type="number" value="${item.qty}" min="1" onchange="updateCartQty('${item.id}', this.value)">
                                            <button onclick="updateCartQty('${item.id}', ${item.qty + 1})">+</button>
                                        </div>
                                        <button class="cart-remove-btn" onclick="removeFromCart('${item.id}')">Remove</button>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `}
            </div>

            ${cart.length > 0 ? `
                <div class="cart-drawer-footer">
                    ${pricing.freeCount > 0 ? `
                        <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #64748b; margin-bottom: 5px;">
                            <span>Item Total:</span>
                            <span>${formatPrice(pricing.rawSubtotal)}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #059669; font-weight: 700; margin-bottom: 8px;">
                            <span>🏷️ BUY 2 GET 1 FREE (${pricing.freeCount} Free):</span>
                            <span>-${formatPrice(pricing.buy2Get1Discount)}</span>
                        </div>
                    ` : ''}
                    <div class="cart-subtotal">
                        <span>Total:</span>
                        <span class="subtotal-amount">${formatPrice(pricing.finalTotal)}</span>
                    </div>
                    <p class="shipping-info-text">🚚 Free Express Delivery • 🎁 BUY 2 GET 1 FREE</p>
                    <a href="checkout.html" class="checkout-btn">Proceed to Checkout</a>
                </div>
            ` : ''}
        </div>
    `;
}

function openCartDrawer() {
    renderCartDrawer();
    setTimeout(() => {
        const el = document.getElementById('cart-drawer-element');
        if (el) el.classList.add('active');
    }, 10);
}

function closeCartDrawer() {
    const drawer = document.getElementById('cart-drawer-element');
    if (drawer) drawer.classList.remove('active');
}

function updateCartUI() {
    const drawer = document.getElementById('cart-drawer-element');
    if (drawer && drawer.classList.contains('active')) {
        renderCartDrawer();
        drawer.classList.add('active');
    }

    const badge = document.getElementById('cart-badge-count');
    if (badge) {
        badge.innerText = getCartCount();
        badge.classList.remove('cart-bounce-anim');
        void badge.offsetWidth;
        badge.classList.add('cart-bounce-anim');
    }
}

dbInit();

window.addEventListener('DOMContentLoaded', () => {
    renderHeader();
    renderFooter();
});

// Expose core functions globally on window
window.getProducts = getProducts;
window.saveProducts = saveProducts;
window.deleteProduct = deleteProduct;
window.getCart = getCart;
window.saveCart = saveCart;
window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.updateCartQty = updateCartQty;
window.clearCart = clearCart;
window.getCartTotal = getCartTotal;
window.getCartPricingBreakdown = getCartPricingBreakdown;
window.getCartCount = getCartCount;
window.saveOrder = saveOrder;
window.getOrders = getOrders;
window.updateOrderStatusInDb = updateOrderStatusInDb;
window.parsePrice = parsePrice;
window.formatPrice = formatPrice;
window.getSettings = getSettings;
window.saveSettings = saveSettings;
window.initFirebase = initFirebase;
window.cleanUndefinedFields = cleanUndefinedFields;
window.renderHeader = renderHeader;
window.renderFooter = renderFooter;
