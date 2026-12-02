import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { getSiteData } from './sanity';
const AdminPanel = lazy(() => import('./AdminPanel'));
import {
  Filter,
  Menu,
  MessageCircle,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Share2,
  Copy,
  X,
} from 'lucide-react';

function productPath(product: Product) {
  return '/product/' + encodeURIComponent(product.id);
}

type Settings = {
  brand: string;
  tagline: string;
  heroTitle: string;
  heroText: string;
  comboSaleEyebrow: string;
  comboSaleTitle: string;
  comboSaleText: string;
  metaPixelId: string;
  whatsapp: string;
  phone: string;
  address: string;
  logoUrl?: string;
  heroImagePath?: string;
  heroImageUrl?: string;
};

type Product = {
  id: string;
  name: string;
  category: string;
  subcategory?: string;
  brand?: string;
  price: number;
  wholesalePrice: number;
  description: string;
  inStock: boolean;
  badge?: string;
  salePrice?: number;
  sizes?: string[];
  colors?: string[];
  image: string;
  images?: string[];
  imagePath?: string;
  imagePaths?: string[];
  originalImagePath?: string;
  originalImagePaths?: string[];
};

type Draft = Omit<Product, 'id' | 'image'>;
type CartItem = { product: Product; qty: number; size?: string };

const defaults: Settings = {
  brand: 'REBORN',
  tagline: 'Wholesale & Retail Fashion',
  heroTitle: 'Style for Everyone',
  heroText: 'Women, Men, Kids, Wigs, Shoes, Perfumes and more — retail and wholesale.',
  comboSaleEyebrow: 'LIMITED PROMO',
  comboSaleTitle: 'Combo Sales',
  comboSaleText: 'Special bundle deals from REBORN. Shop selected combinations at promotional prices while they last.',
  metaPixelId: '',
  whatsapp: '09060759664',
  phone: '07031339024',
  address: 'Warri, Delta State, Nigeria',
};

const blank: Draft = {
  name: '',
  category: 'Women',
  brand: 'REBORN',
  price: 0,
  wholesalePrice: 0,
  description: '',
  inStock: true,
  sizes: ['S', 'M', 'L', 'XL', '2XL', '3XL'],
  colors: [],
  imagePaths: [],
};

const cats = ['All', 'Women', 'Men', 'Unisex', 'Kids', 'Wigs', 'Shoes', 'Perfumes', 'Accessories'];
const menSizes = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
const money = (n: number) => '₦' + Number(n || 0).toLocaleString();
const phoneNumber = (v: string) => v.replace(/\D/g, '').replace(/^0/, '234');
const effectivePrice = (p: Product) => (p.salePrice && p.salePrice < p.price ? p.salePrice : p.price);
const collectionSlug = (name: string) => name.toLowerCase().replace(/\s+/g, '-');

function metaTrack(event: string, data?: Record<string, unknown>) {
  const fbq = (window as any).fbq;
  if (typeof fbq === 'function' && (window as any).__rebornMetaPixelId) fbq('track', event, data || {});
  const gtag = (window as any).gtag;
  if (typeof gtag === 'function') {
    const eventName: Record<string, string> = { PageView: 'page_view', ViewContent: 'view_item', AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', Contact: 'contact' };
    gtag('event', eventName[event] || event.toLowerCase(), { ...(data || {}), currency: 'NGN' });
  }
}

function initMetaPixel(pixelId: string) {
  const id = String(pixelId || '').trim();
  if (!/^\d{5,30}$/.test(id)) return;
  const w = window as any;
  if (!w.fbq) {
    const fbq: any = function (...args: any[]) { fbq.callMethod ? fbq.callMethod.apply(fbq, args) : fbq.queue.push(args); };
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];
    w.fbq = fbq;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }
  if (w.__rebornMetaPixelId !== id) {
    w.fbq('init', id);
    w.__rebornMetaPixelId = id;
    w.fbq('track', 'PageView');
  }
}

const parseCollectionHash = () => {
  const raw = location.hash.replace(/^#collection\/?/, '');
  if (!raw || location.hash === '#admin') return { category: 'All', subcategory: '' };
  const [catSlug, subSlug] = raw.split('/');
  const category = cats.slice(1).find((c) => collectionSlug(c) === catSlug) || 'All';
  const subcategory = subSlug === 'denim' ? 'Denim' : subSlug === 'baggy-jean' ? 'Baggy Jean' : '';
  return { category, subcategory };
};

const collectionCopy: Record<string, { title: string; text: string }> = {
  Women: { title: "Women's Collection", text: 'Shop stylish women’s fashion for everyday wear, outings and special occasions.' },
  Men: { title: "Men's Collection", text: 'Explore denim, baggy fits, polos and everyday men’s fashion.' },
  Unisex: { title: 'Unisex Collection', text: 'Shop versatile styles designed for everyone, including polos, tees, hoodies and more.' },
  Kids: { title: "Kids' Collection", text: 'Comfortable, stylish fashion and essentials for children.' },
  Wigs: { title: 'Wigs Collection', text: 'Explore beautiful wigs and hair options selected for everyday and occasion looks.' },
  Shoes: { title: 'Shoes Collection', text: 'Shop footwear for everyday style, work, outings and special occasions.' },
  Perfumes: { title: 'Perfumes Collection', text: 'Discover fragrances for personal use, gifting and everyday confidence.' },
  Accessories: { title: 'Accessories Collection', text: 'Complete your look with practical and stylish fashion accessories.' },
};

function App() {
  const [settings, setSettings] = useState<Settings>(() => {
    try { const cache = JSON.parse(sessionStorage.getItem('reborn-catalogue-v2') || 'null'); return cache?.savedAt > Date.now() - 300000 ? { ...defaults, ...cache.settings } : defaults; } catch { return defaults; }
  });
  const [adminMode, setAdminMode] = useState(location.hash === '#admin');
  const initialCollection = parseCollectionHash();
  const [products, setProducts] = useState<Product[]>(() => {
    try { const cache = JSON.parse(sessionStorage.getItem('reborn-catalogue-v2') || 'null'); return cache?.savedAt > Date.now() - 300000 && Array.isArray(cache.products) ? cache.products : []; } catch { return []; }
  });
  const [category, setCategory] = useState(initialCollection.category);
  const [selected, setSelected] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState('');
  const [menu, setMenu] = useState(false);
  const [loading, setLoading] = useState(() => {
    try { return !sessionStorage.getItem('reborn-catalogue-v2'); } catch { return true; }
  });
  const [catalogueError, setCatalogueError] = useState(false);
  const [menTab, setMenTab] = useState(initialCollection.subcategory || 'All Men');
  const [menBrand, setMenBrand] = useState('All');
  const [menSize, setMenSize] = useState('All');
  const [showFilters, setShowFilters] = useState(false);
  const [shopSubcategory, setShopSubcategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('featured');
  const [cartOpen, setCartOpen] = useState(false);
  const [comboSaleOnly, setComboSaleOnly] = useState(location.hash === '#promo/combo-sales');
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('reborn-cart') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const onHash = () => {
      setAdminMode(location.hash === '#admin');
      setComboSaleOnly(location.hash === '#promo/combo-sales');
      if (location.hash !== '#promo/combo-sales') {
        const next = parseCollectionHash();
        setCategory(next.category);
        if (next.category === 'Men') setMenTab(next.subcategory || 'All Men');
      }
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const copy = collectionCopy[category];
    document.title = copy ? `${copy.title} | REBORN Collections` : 'REBORN Fashion | Women, Men, Kids, Wigs, Shoes & Perfumes';
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', copy ? `${copy.text} Wholesale and retail shopping from REBORN Collections.` : 'Shop REBORN for women, men and kids fashion, wigs, shoes and perfumes. Wholesale and retail orders with WhatsApp availability confirmation.');
  }, [category]);

  useEffect(() => {
    localStorage.setItem('reborn-cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (settings.metaPixelId) initMetaPixel(settings.metaPixelId);
  }, [settings.metaPixelId]);

  useEffect(() => {
    if (!settings.metaPixelId) return;
    // Initial PageView is sent after Pixel initialization; send subsequent virtual page views only.
    if (category !== 'All' || comboSaleOnly) metaTrack('PageView');
    if (comboSaleOnly) {
      metaTrack('ViewContent', { content_name: settings.comboSaleTitle, content_category: 'Combo Sales', content_type: 'product_group' });
    } else if (category !== 'All') {
      metaTrack('ViewContent', { content_name: category + ' Collection', content_category: category, content_type: 'product_group' });
    }
  }, [category, comboSaleOnly, settings.metaPixelId, settings.comboSaleTitle]);

  const comboSales = products.filter((p) => p.badge === 'Combo Sale');

  async function load() {
    try {
      const data = await getSiteData();
      setSettings({ ...defaults, ...data.settings });
      setProducts(data.products || []);
      try { sessionStorage.setItem('reborn-catalogue-v2', JSON.stringify({ savedAt: Date.now(), settings: data.settings, products: data.products || [] })); } catch { /* Storage unavailable or full; live data still works. */ }
      setCatalogueError(false);
    } catch (e) {
      console.error('Could not load Sanity content', e);
      setCatalogueError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 300000);
    return () => clearInterval(timer);
  }, []);

  const menProducts = products.filter((p) => p.category === 'Men');
  const categoryProducts = category === 'All' ? products : products.filter((p) => p.category === category);
  const subcategories = Array.from(new Set(categoryProducts.map((p) => p.subcategory).filter((v): v is string => Boolean(v)))).sort();
  useEffect(() => { setShopSubcategory('All'); }, [category]);
  const menBrands = Array.from(new Set(menProducts.map((p) => p.brand || 'REBORN'))).sort();
  const list = useMemo(() => {
    if (comboSaleOnly) return products.filter((p) => p.badge === 'Combo Sale');
    if (category !== 'Men') {
      const filtered = (category === 'All' ? products : products.filter((p) => p.category === category)).filter((p) => shopSubcategory === 'All' || p.subcategory === shopSubcategory);
      return sortOrder === 'price-low' ? [...filtered].sort((a, b) => effectivePrice(a) - effectivePrice(b)) : sortOrder === 'price-high' ? [...filtered].sort((a, b) => effectivePrice(b) - effectivePrice(a)) : filtered;
    }
    return menProducts.filter(
      (p) =>
        (menTab === 'All Men' || p.subcategory === menTab) &&
        (menBrand === 'All' || (p.brand || 'REBORN') === menBrand) &&
        (menSize === 'All' || (p.sizes || []).includes(menSize)),
    );
  }, [products, category, menTab, menBrand, menSize, comboSaleOnly, shopSubcategory, sortOrder]);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartTotal = cart.reduce((sum, item) => sum + effectivePrice(item.product) * item.qty, 0);

  const productLink = (p: Product) => 'https://reborncollections.com' + productPath(p);

  async function shareProduct(p: Product) {
    const url = productLink(p);
    if (navigator.share) {
      try { await navigator.share({ title: p.name + ' | REBORN Collections', text: 'See ' + p.name + ' at REBORN Collections', url }); return; }
      catch (error) { if ((error as Error)?.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); window.alert('Product link copied! Paste it into WhatsApp, Facebook or Instagram.'); }
    catch { window.prompt('Copy this product link:', url); }
  }

  async function shareProductPhoto(p: Product) {
    const url = productLink(p);
    const photo = p.images?.[0] || p.image;
    try {
      if (!photo || !photo.startsWith('https://cdn.sanity.io/')) throw new Error('No product photo available');
      const imageUrl = new URL(photo);
      imageUrl.searchParams.delete('auto');
      imageUrl.searchParams.set('fm', 'jpg');
      imageUrl.searchParams.set('w', '1080');
      imageUrl.searchParams.set('q', '85');
      const response = await fetch(imageUrl.toString());
      if (!response.ok) throw new Error('Image could not be loaded');
      const blob = await response.blob();
      const file = new File([blob], 'reborn-product-' + p.id.replace(/[^a-z0-9_-]/gi, '-') + '.jpg', { type: 'image/jpeg' });
      const data = { files: [file], title: p.name, text: p.name + ' — REBORN Collections\\n' + url };
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share(data);
        return;
      }
      window.alert('Photo sharing is not supported on this browser. The product link will be copied instead.');
      await shareProduct(p);
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
      window.alert('Unable to share the product photo. You can still share its link.');
      await shareProduct(p);
    }
  }

  function openProduct(p: Product) {
    metaTrack('ViewContent', { content_ids: [p.id], content_name: p.name, content_category: p.category, content_type: 'product', value: effectivePrice(p), currency: 'NGN' });
    setSelected(p);
    setSelectedSize(p.sizes?.[0] || '');
  }

  function addToCart(p: Product, size?: string) {
    metaTrack('AddToCart', { content_ids: [p.id], content_name: p.name, content_category: p.category, content_type: 'product', value: effectivePrice(p), currency: 'NGN' });
    setCart((current) => {
      const index = current.findIndex((item) => item.product.id === p.id && (item.size || '') === (size || ''));
      if (index >= 0) {
        return current.map((item, i) => (i === index ? { ...item, qty: item.qty + 1 } : item));
      }
      return [...current, { product: p, qty: 1, size }];
    });
    setSelected(null);
    setCartOpen(true);
  }

  function updateQty(index: number, qty: number) {
    if (qty <= 0) setCart((c) => c.filter((_, i) => i !== index));
    else setCart((c) => c.map((item, i) => (i === index ? { ...item, qty } : item)));
  }

  function cartSummary(prefix: string) {
    const lines = cart.map(
      (item, i) =>
        `${i + 1}. ${item.product.name}${item.size ? ' - Size ' + item.size : ''} x${item.qty} — ${money(
          effectivePrice(item.product) * item.qty,
        )}`,
    );
    return [prefix, '', ...lines, '', 'Total: ' + money(cartTotal)].join('\n');
  }

  function paymentInstructions(total: number) {
    return [
      '',
      'PAYMENT DETAILS',
      'Account name: Reborn Classica collection',
      'Bank: Moniepoint',
      'Account number: 5107360858',
      'Amount to transfer: ' + money(total),
      '',
      'Please confirm product availability, delivery cost and final order total with REBORN on WhatsApp before making any payment. Share a receipt only after payment is confirmed.',
    ].join('\n');
  }

  function whatsappCheckout() {
    if (!cart.length) return;
    metaTrack('InitiateCheckout', { content_ids: cart.map((item) => item.product.id), content_type: 'product', value: cartTotal, currency: 'NGN', num_items: cart.reduce((sum, item) => sum + item.qty, 0) });
    metaTrack('Contact', { content_name: 'WhatsApp cart checkout', content_ids: cart.map((item) => item.product.id) });
    const reference = 'RBW-' + Date.now().toString(36).toUpperCase();
    const text = cartSummary('Hello REBORN, I want to checkout these items:') + '\n\nOrder reference: ' + reference + paymentInstructions(cartTotal);
    window.open('https://wa.me/' + phoneNumber(settings.whatsapp) + '?text=' + encodeURIComponent(text), '_blank');
  }

  function singleWhatsAppCheckout(p: Product, size?: string) {
    const total = effectivePrice(p);
    metaTrack('InitiateCheckout', { content_ids: [p.id], content_name: p.name, content_category: p.category, content_type: 'product', value: total, currency: 'NGN', num_items: 1 });
    metaTrack('Contact', { content_name: 'WhatsApp product checkout', content_ids: [p.id] });
    const reference = 'RBW-' + Date.now().toString(36).toUpperCase();
    const text = [
      'Hello REBORN, I want to buy this item:',
      '',
      p.name + (size ? ' - Size ' + size : ''),
      'Price: ' + money(total),
      'Order reference: ' + reference,
      paymentInstructions(total),
    ].join('\n');
    window.open('https://wa.me/' + phoneNumber(settings.whatsapp) + '?text=' + encodeURIComponent(text), '_blank');
  }

  if (adminMode) return <Suspense fallback={<div className='empty'>Loading store management…</div>}><AdminPanel /></Suspense>;

  return (
    <div className='site'>
      <header>
        <div className='announcementBar'>THE REBORN EDIT · FASHION FOR EVERY OCCASION <span>WHOLESALE & RETAIL · WARRI, NIGERIA</span></div>
        <nav>
          <a href='#top' className='brand'>
            {settings.logoUrl ? <img src={settings.logoUrl} alt='REBORN logo' /> : settings.brand}
          </a>
          <div className={'nav ' + (menu ? 'open' : '')}>
            {cats.slice(1).map((c) => (
              <button key={c} onClick={() => { location.hash = '#collection/' + collectionSlug(c); setCategory(c); setMenu(false); }}>
                {c}
              </button>
            ))}
          </div>
          <div className='navActions'>
            <button className='cartButton' onClick={() => setCartOpen(true)}>
              <ShoppingCart size={19} /> Cart {cartCount > 0 && <span>{cartCount}</span>}
            </button>
            <button className='menu' onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
          </div>
        </nav>
        <section className='hero'>
          <div>
            <small>{category === 'All' ? 'WHOLESALE & RETAIL' : 'REBORN COLLECTION'}</small>
            <h1>{category === 'All' ? settings.heroTitle : collectionCopy[category]?.title || category + ' Collection'}</h1>
            <p>{category === 'All' ? settings.heroText : collectionCopy[category]?.text}</p>
            <a href='#shop'>{category === 'All' ? 'Shop Collection' : 'Shop ' + category}</a>
          </div>
          {settings.heroImageUrl ? (
            <div className='heroVisual'>
              <div className='heroArch'></div>
              <img src={settings.heroImageUrl} alt='REBORN fashion model' fetchPriority='high' decoding='async' />
            </div>
          ) : (
            <div className='heroBox'><ShoppingBag /><b>REBORN Collections</b><span>{settings.address}</span></div>
          )}
        </section>
      </header>

      <main id='shop'>
        {category === 'All' && !comboSaleOnly && <section className='editorialIntro' aria-label='Explore fashion collections'><div><small>THE REBORN EDIT</small><h2>Find your next favourite look.</h2><p>Thoughtfully curated fashion, wigs, footwear and accessories for everyday style and special moments.</p></div><div className='editorialCategories'>{['Women','Men','Kids','Wigs','Shoes','Accessories'].map((c) => <button key={c} onClick={() => { location.hash = '#collection/' + collectionSlug(c); setCategory(c); }}><span>{c}</span><span aria-hidden='true'>↗</span></button>)}</div></section>}

        {comboSales.length > 0 && !comboSaleOnly && (
          <section className='newArrivalShowcase' aria-label='Combo sales promotion'>
            <div className='newArrivalTop'>
              <div><small>{settings.comboSaleEyebrow}</small><h2>{settings.comboSaleTitle}</h2><p>{settings.comboSaleText}</p></div>
              <div className='newArrivalActions'><button onClick={() => { location.hash = '#promo/combo-sales'; setComboSaleOnly(true); }}>Shop Combo Sales</button></div>
            </div>
            <div className='grid'>{comboSales.slice(0, 4).map((p) => <article key={p.id}><a className='photo' href={productPath(p)}><img src={p.image} alt={p.name} loading="lazy" decoding="async" width="640" height="800" onError={(event) => { const img = event.currentTarget; img.onerror = null; img.src = '/reborn-logo.svg'; }} /><span>COMBO SALE</span></a><div className='info'><small>{p.category}</small><h3><a href={productPath(p)}>{p.name}</a></h3><div><b>{money(effectivePrice(p))}</b><em>Promo bundle</em></div><div className='cardActions'><button onClick={() => openProduct(p)}>Quick view</button><button onClick={() => shareProduct(p)}><Share2 size={15} /> Share</button><button onClick={() => addToCart(p, p.sizes?.[0])}><ShoppingCart size={15} /> Add</button></div></div></article>)}</div>
          </section>
        )}
        <div className='shopHead'>
          <div>
            <small>DISCOVER THE COLLECTION</small>
            <h2>{comboSaleOnly ? settings.comboSaleTitle : category === 'All' ? 'Shop the latest edit' : collectionCopy[category]?.title || category + ' Collection'}</h2>
            <p>{comboSaleOnly ? settings.comboSaleText : category === 'All' ? 'Explore the newest pieces in our fashion collection. Confirm stock and sizing before ordering.' : collectionCopy[category]?.text}</p>
          </div>
          <button onClick={load}><RefreshCw size={17} /> Refresh</button>
        </div>
        <div className='chips'>
          {comboSaleOnly && <button className='active'>Combo Sales</button>}
          {cats.map((c) => (
            <button key={c} className={category === c ? 'active' : ''} onClick={() => { if (c === 'All') location.hash = ''; else location.hash = '#collection/' + collectionSlug(c); setCategory(c); }}>{c}</button>
          ))}
        </div>

        {category !== 'Men' && !comboSaleOnly && <div className='catalogueToolbar'><div className='catalogueSubcategories' aria-label='Filter by collection'><button className={shopSubcategory === 'All' ? 'active' : ''} onClick={() => setShopSubcategory('All')}>All styles</button>{subcategories.map((sub) => <button key={sub} className={shopSubcategory === sub ? 'active' : ''} onClick={() => setShopSubcategory(sub)}>{sub}</button>)}</div><label>Sort <select aria-label='Sort products' value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}><option value='featured'>Featured</option><option value='price-low'>Price: low to high</option><option value='price-high'>Price: high to low</option></select></label></div>}
        {category === 'Men' && (
          <>
            <section className='menBanner'>
              <div>
                <small>REBORN MEN</small>
                <h2>Premium Men's Jeans & Streetwear</h2>
                <p>Denim, baggy fits and everyday trousers — retail and wholesale.</p>
                <div className='menTabs'>
                  {['All Men', 'Denim', 'Baggy Jean'].map((tab) => (
                    <button key={tab} className={menTab === tab ? 'active' : ''} onClick={() => { setMenTab(tab); location.hash = tab === 'All Men' ? '#collection/men' : '#collection/men/' + collectionSlug(tab); }}>{tab}</button>
                  ))}
                </div>
              </div>
              <div className='denimArt'><span>R</span><b>DENIM</b></div>
            </section>
            <button className='mobileFilter' onClick={() => setShowFilters(!showFilters)}>
              <Filter size={17} /> Filter by brand & size
            </button>
            <div className='menShop'>
              <aside className={showFilters ? 'show' : ''}>
                <div className='filterBlock'>
                  <b>BRAND</b>
                  <label><input type='radio' name='brand' checked={menBrand === 'All'} onChange={() => setMenBrand('All')} /> All brands</label>
                  {menBrands.map((b) => (
                    <label key={b}><input type='radio' name='brand' checked={menBrand === b} onChange={() => setMenBrand(b)} /> {b}</label>
                  ))}
                </div>
                <div className='filterBlock'>
                  <b>SIZE</b>
                  <label><input type='radio' name='size' checked={menSize === 'All'} onChange={() => setMenSize('All')} /> All sizes</label>
                  {menSizes.map((s) => (
                    <label key={s}><input type='radio' name='size' checked={menSize === s} onChange={() => setMenSize(s)} /> {s}</label>
                  ))}
                </div>
              </aside>
              <ProductGrid list={list} loading={loading} open={openProduct} add={addToCart} shareProduct={shareProduct} />
            </div>
          </>
        )}
        {category !== 'Men' && <ProductGrid list={list} loading={loading} open={openProduct} add={addToCart} shareProduct={shareProduct} />}
      </main>

      <section aria-labelledby='shopping-help-title' style={{maxWidth:1100,margin:'2rem auto',padding:'1.5rem'}}>
        <h2 id='shopping-help-title'>Shopping with REBORN Collections — frequently asked questions</h2>
        <p>Explore clothing for women, men and kids, wigs, shoes, perfumes and accessories at REBORN Collections. Contact our team to confirm current availability before ordering.</p>
        <details><summary>Where is REBORN Collections based?</summary><p>REBORN Collections is based in Warri, Delta State, Nigeria. Contact us to confirm pickup and delivery arrangements.</p></details>
        <details><summary>Can I order clothing, wigs, shoes and accessories on WhatsApp?</summary><p>Yes. Select an item and use the Buy on WhatsApp option to contact the REBORN team. Please confirm the selected size, current availability and final total before payment.</p></details>
        <details><summary>Does REBORN Collections offer retail and wholesale fashion?</summary><p>REBORN Collections presents retail and wholesale fashion options. Contact the team to confirm quantity requirements, current prices and stock for your order.</p></details>
        <details><summary>How can I confirm my clothing size?</summary><p>Check the sizes listed on the product and ask the REBORN team for item-specific measurements before ordering. Available sizes vary by product.</p></details>
        <details><summary>Does REBORN Collections deliver across Nigeria?</summary><p>Delivery destinations, fees and timing must be confirmed with the REBORN team before payment. Do not assume a delivery option is available until confirmed.</p></details>
      </section>
      {catalogueError && <div role='alert' className='empty'>The latest products could not be refreshed. Please check your connection and try again. <button onClick={() => void load()}>Retry</button></div>}
      <footer><b>{settings.brand}</b><span>{settings.tagline}</span><a onClick={() => metaTrack('Contact', { content_name: 'Footer WhatsApp' })} href={'https://wa.me/' + phoneNumber(settings.whatsapp)}>WhatsApp</a></footer>
      <a className='float' onClick={() => metaTrack('Contact', { content_name: 'Floating WhatsApp chat' })} href={'https://wa.me/' + phoneNumber(settings.whatsapp)}><MessageCircle /> Chat</a>

      {selected && (
        <div className='modal' onClick={() => setSelected(null)}>
          <div className='productModal' onClick={(e) => e.stopPropagation()}>
            <button className='close' onClick={() => setSelected(null)}><X /></button>
            <div className='gallery'>
              <img src={selected.image} alt={selected.name} loading="lazy" decoding="async" onError={(event) => { const img = event.currentTarget; img.onerror = null; img.src = '/reborn-logo.svg'; }} />
              {selected.images && selected.images.length > 1 && (
                <div>{selected.images.map((img, n) => <img key={img + n} src={img} alt={selected.name + ' ' + (n + 1)} />)}</div>
              )}
            </div>
            <div className='detail'>
              <small>{selected.brand || 'REBORN'} · {selected.category}</small>
              <h2>{selected.name}</h2>
              <h3>{money(effectivePrice(selected))}</h3>
              <p>{selected.description}</p>
              {!!selected.colors?.length && <p className='availableColors'><strong>Colours:</strong> {selected.colors.join(' · ')}</p>}
              {!!selected.sizes?.length && (
                <label className='sizeSelect'>Size
                  <select value={selectedSize} onChange={(e) => setSelectedSize(e.target.value)}>
                    {selected.sizes.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
              )}
              <div className='productActions'>
                <a href={productPath(selected)}>Open product page</a>
                <button onClick={() => shareProduct(selected)}><Share2 size={18} /> Share link</button><button onClick={() => shareProductPhoto(selected)}><Share2 size={18} /> Share photo + link</button>
                <button onClick={() => { const url = productLink(selected); navigator.clipboard?.writeText(url).then(() => window.alert('Product link copied!')).catch(() => window.prompt('Copy product link:', url)); }}><Copy size={18} /> Copy link</button>
                <button className='addCart' onClick={() => addToCart(selected, selectedSize || undefined)}><ShoppingCart size={18} /> Add to cart</button>
                <button className='whatsappButton' onClick={() => singleWhatsAppCheckout(selected, selectedSize || undefined)}><MessageCircle size={18} /> Buy on WhatsApp</button>
                <a onClick={() => metaTrack('Contact', { content_ids: [selected.id], content_name: selected.name, content_category: selected.category })} href={'https://wa.me/' + phoneNumber(settings.whatsapp) + '?text=' + encodeURIComponent('Hello REBORN, is ' + selected.name + (selectedSize ? ' in size ' + selectedSize : '') + ' available?')}>
                  <MessageCircle size={18} /> Check availability
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className='cartDrawer'>
          <div className='cartPanel'>
            <div className='cartHead'><h2>Your cart</h2><button onClick={() => setCartOpen(false)}><X /></button></div>
            {!cart.length ? (
              <div className='empty'><ShoppingCart /><b>Your cart is empty</b></div>
            ) : (
              <>
                <div className='cartLines'>
                  {cart.map((item, index) => (
                    <div className='cartLine' key={item.product.id + (item.size || '')}>
                      <img src={item.product.image} alt={item.product.name} loading="lazy" decoding="async" onError={(event) => { const img = event.currentTarget; img.onerror = null; img.src = '/reborn-logo.svg'; }} />
                      <div><b>{item.product.name}</b>{item.size && <small>Size: {item.size}</small>}<span>{money(effectivePrice(item.product))}</span></div>
                      <div className='qty'>
                        <button onClick={() => updateQty(index, item.qty - 1)}><Minus size={14} /></button>
                        <b>{item.qty}</b>
                        <button onClick={() => updateQty(index, item.qty + 1)}><Plus size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className='cartTotal'><span>Total</span><b>{money(cartTotal)}</b></div>
                <div className='cartCheckoutButtons'>
                  <button className='whatsappButton' onClick={whatsappCheckout}><MessageCircle size={18} /> Checkout & Pay on WhatsApp</button>
                  <p className='hint'>Your order summary, total and Moniepoint transfer details will open in WhatsApp DM. Send your receipt there after payment.</p>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ProductGrid({
  list,
  loading,
  open,
  add,
  shareProduct,
}: {
  list: Product[];
  loading: boolean;
  open: (p: Product) => void;
  add: (p: Product, size?: string) => void;
  shareProduct: (p: Product) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(20);
  useEffect(() => { setVisibleCount(20); }, [list]);
  if (loading) return <div className='empty'>Loading…</div>;
  if (!list.length) return <div className='empty'><Package /><b>No products match these filters</b><p>Try another brand, size or collection.</p></div>;
  return (
    <div className='catalogueResults'><div className='grid'>
      {list.slice(0, visibleCount).map((p) => (
        <article key={p.id}>
          <a className='photo' href={productPath(p)}><img src={p.image} alt={p.name} loading="lazy" decoding="async" onError={(event) => { const img = event.currentTarget; img.onerror = null; img.src = '/reborn-logo.svg'; }} />{p.badge && <span>{p.badge}</span>}</a>
          <div className='info'>
            <small>{p.brand || 'REBORN'} · {p.category}{p.subcategory ? ' · ' + p.subcategory : ''}</small>
            <h3><a href={productPath(p)}>{p.name}</a></h3>
            <div><b>{money(effectivePrice(p))}</b>{p.wholesalePrice > 0 && <em>Wholesale {money(p.wholesalePrice)}</em>}</div>
            <div className='sizeLine'>{(p.sizes || []).slice(0, 6).map((s) => <span key={s}>{s}</span>)}{(p.colors || []).slice(0, 3).map((c) => <span key={c}>{c}</span>)}</div>
            <div className='cardActions'>
              <button onClick={() => open(p)}>Quick view</button><button onClick={() => shareProduct(p)}><Share2 size={15} /> Share</button>
              <button onClick={() => add(p, p.sizes?.[0])}><ShoppingCart size={15} /> Add</button>
            </div>
          </div>
        </article>
      ))}
    </div>{visibleCount < list.length && <div className='loadMoreWrap'><p>Showing {Math.min(visibleCount, list.length)} of {list.length} products</p><button onClick={() => setVisibleCount((n) => n + 20)}>Load more products</button></div>}</div>
  );
}

export default App;
