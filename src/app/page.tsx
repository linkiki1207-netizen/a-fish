'use client'

import React, { useEffect, useState, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { 
  CheckCircle, Truck, X, ShoppingCart, 
  MessageSquare, LogOut, Lock, 
  Package, ShieldCheck, Sparkles, Clock, CreditCard, Send, MapPin, ExternalLink, Globe, Save, Info, ZoomIn, FileText, ChevronLeft, ChevronRight, Image as ImageIcon, Megaphone, Ticket, Box, Flame, Snowflake
} from 'lucide-react'

interface ProductVariant {
  name: string
  price?: number
  cost?: number
}

interface Product {
  id: string
  batch_id?: string
  batch_name?: string
  name: string
  price: number
  cost?: number
  stock?: number
  image_url?: string | null
  image_urls?: string[] | null
  description?: string | null
  variants?: (ProductVariant | string)[]
  spec?: string | null
  category?: string | null
  main_category?: 'overseas' | 'selected'
  sub_category?: 'limited' | 'international' | 'ambient' | 'refrigerated' | 'frozen'
  status?: string
  created_at?: string
  is_active?: boolean
}

interface CartItem {
  id: string
  productId: string
  batch_id?: string
  batch_name?: string
  name: string
  price: number
  selectedVariant?: string
  quantity: number
  image_url?: string | null
  isLive?: boolean
}

interface Batch {
  id: string
  name: string
  status?: string
}

interface LineUser {
  userId: string
  displayName: string
  pictureUrl?: string
}

function StoreContent() {
  const [batches, setBatches] = useState<Batch[]>([])
  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL')
  
  const [mainTab, setMainTab] = useState<'overseas' | 'selected'>('overseas')
  const [subTab, setSubTab] = useState<string>('limited')

  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
   
  const [announcement, setAnnouncement] = useState('')
  const [shippingFeeSetting, setShippingFeeSetting] = useState(60)
  const [thresholdSetting, setThresholdSetting] = useState(2000)
  const [isFreeShippingAllSetting, setIsFreeShippingAllSetting] = useState(false)

  const [availableCoupons, setAvailableCoupons] = useState<any[]>([])
  const [myClaimedCoupons, setMyClaimedCoupons] = useState<any[]>([])
  const [allUserClaimedIds, setAllUserClaimedIds] = useState<string[]>([])
  const [appliedCoupons, setAppliedCoupons] = useState<Record<string, { id: string; code: string; discount: number }>>({})
   
  const [activeDetailProduct, setActiveDetailProduct] = useState<Product | null>(null)
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [zoomImageSrc, setZoomImageSrc] = useState<string | null>(null)

  const [orderSuccess, setOrderSuccess] = useState<{
    lineName: string
    total: number
    count: number
    batchCount: number
  } | null>(null)

  const [isCartOpen, setIsCartOpen] = useState(false)
  const [addedItemModal, setAddedItemModal] = useState<{
    name: string
    variant?: string
    price: number
    isLive: boolean
  } | null>(null)

  const [lineUser, setLineUser] = useState<LineUser | null>(null)
  const [showLoginPrompt, setShowLoginPrompt] = useState(false)
   
  const [memberModalOpen, setMemberModalOpen] = useState(false)
  const [memberTab, setMemberTab] = useState<'profile' | 'coupons' | 'contact'>('profile')
  const [couponSubTab, setCouponSubTab] = useState<'claim' | 'wallet'>('claim')
   
  const [ordersModalOpen, setOrdersModalOpen] = useState(false)
  const [buyerOrderTab, setBuyerOrderTab] = useState<'active' | 'shipping' | 'shipped' | 'completed'>('active')
  const [myOrders, setMyOrders] = useState<any[]>([])

  const [savedName, setSavedName] = useState('')
  const [savedPhone, setSavedPhone] = useState('')
  const [savedStore, setSavedStore] = useState('')
  const [profileSavedMsg, setProfileSavedMsg] = useState('')

  const [payModalBatch, setPayModalBatch] = useState<{
    batch_name: string
    amount: number
    orderIds: string[]
    couponId?: string
    couponCode?: string
    discountAmount?: number
  } | null>(null)
   
  const [bankLast5, setBankLast5] = useState('')
  const [shippingName, setShippingName] = useState('')
  const [shippingPhone, setShippingPhone] = useState('')
  const [shippingStore, setShippingStore] = useState('')
  const [reportingPay, setReportingPay] = useState(false)

  useEffect(() => {
    fetchBatchesAndProducts()
    checkUserSession()
    loadSavedProfile()
    fetchSiteSettings()
    fetchPublicCoupons()

    const handleEmapMessage = (event: MessageEvent) => {
      if (event.data && (event.data.fullStoreInfo || event.data.storeName)) {
        const rawName = event.data.storeName || ''
        const cleanName = rawName.endsWith('門市') ? rawName : `${rawName}門市`
        const storeId = event.data.storeId || ''
        const storeInfoStr = `7-11 ${cleanName} (${storeId})`
        setShippingStore(storeInfoStr)
        setSavedStore(storeInfoStr)
      }
    }
    window.addEventListener('message', handleEmapMessage)
    return () => window.removeEventListener('message', handleEmapMessage)
  }, [])

  useEffect(() => {
    if (lineUser) {
      fetchCloudCart(lineUser.userId)
      fetchMyClaimedCoupons(lineUser.userId)
    } else {
      setCart([])
      setMyClaimedCoupons([])
      setAllUserClaimedIds([])
    }
  }, [lineUser])

  const fetchSiteSettings = async () => {
    try {
      const { data } = await supabase.from('site_settings').select('*').limit(1).single()
      if (data) {
        setAnnouncement(data.announcement || '')
        setShippingFeeSetting(Number(data.shipping_fee) || 60)
        setThresholdSetting(Number(data.free_shipping_threshold) || 2000)
        setIsFreeShippingAllSetting(Boolean(data.is_free_shipping_all))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const fetchPublicCoupons = async () => {
    try {
      const { data } = await supabase.from('coupons').select('*').eq('is_active', true).order('created_at', { ascending: false })
      if (data) setAvailableCoupons(data)
    } catch (err) {
      console.error(err)
    }
  }

  const fetchMyClaimedCoupons = async (userId: string) => {
    try {
      const { data } = await supabase.from('user_coupons').select('coupon_id, coupons(*)').eq('user_id', userId)
      if (data) {
        const list = data.map((item: any) => item.coupons).filter(Boolean)
        setMyClaimedCoupons(list)
      }

      const { data: orderData } = await supabase.from('orders').select('note').eq('line_name', lineUser?.displayName || '')
      const usedCodes: string[] = []
      if (orderData) {
        orderData.forEach((ord: any) => {
          if (ord.note && ord.note.includes('優惠券:')) {
            const match = ord.note.match(/優惠券:\s*([^,]+)/)
            if (match) usedCodes.push(match[1].trim())
          }
        })
      }

      const { data: allCoupons } = await supabase.from('coupons').select('id, code')
      const claimedOrUsedIds: string[] = []
      if (allCoupons) {
        allCoupons.forEach(cp => {
          const inWallet = data?.some((item: any) => item.coupon_id === cp.id)
          const inHistory = usedCodes.includes(cp.code)
          if (inWallet || inHistory) {
            claimedOrUsedIds.push(cp.id)
          }
        })
      }
      setAllUserClaimedIds(claimedOrUsedIds)

    } catch (err) {
      console.error(err)
    }
  }

  const handleClaimCoupon = async (coupon: any) => {
    if (!lineUser) return
    try {
      const { error } = await supabase.from('user_coupons').insert([{ user_id: lineUser.userId, coupon_id: coupon.id }])
      if (error) {
        if (error.code === '23505') alert('您已經領取過這張優惠券囉！')
        else throw error
        return
      }
      alert(`🎉 成功領取優惠券「${coupon.code}」！`)
      await fetchMyClaimedCoupons(lineUser.userId)
    } catch (err) {
      console.error(err)
      alert('領取失敗')
    }
  }

  const fetchCloudCart = async (userId: string) => {
    try {
      const { data: batchData } = await supabase.from('batches').select('id, status')
      const activeBatchIds = (batchData || []).filter(b => !b.status || b.status === 'active').map(b => b.id)

      const { data, error } = await supabase.from('cart_items').select('*').eq('user_id', userId)
      if (error) throw error
      if (data) {
        const validItems = []
        for (const ci of data) {
          if (ci.batch_id && !activeBatchIds.includes(ci.batch_id)) {
            await supabase.from('cart_items').delete().eq('id', ci.id)
          } else {
            validItems.push(ci)
          }
        }
        const mappedCart: CartItem[] = validItems.map((ci: any) => ({
          id: ci.id,
          productId: ci.product_id,
          batch_id: ci.batch_id,
          batch_name: ci.batch_name,
          name: ci.product_name,
          price: ci.price,
          selectedVariant: ci.selected_variant || undefined,
          quantity: ci.quantity,
          image_url: ci.image_url,
          isLive: false
        }))
        setCart(mappedCart)
      }
    } catch (err) {
      console.error(err)
    }
  }

  const loadSavedProfile = () => {
    try {
      const localProfile = localStorage.getItem('fish_buyer_profile')
      if (localProfile) {
        const p = JSON.parse(localProfile)
        setSavedName(p.name || '')
        setSavedPhone(p.phone || '')
        setSavedStore(p.store || '')
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    if (savedPhone.trim().length !== 10 || !savedPhone.trim().startsWith('09')) {
      alert('手機號碼格式錯誤！必須為 10 碼且以 09 開頭。')
      return
    }
    const profileData = { name: savedName, phone: savedPhone, store: savedStore }
    localStorage.setItem('fish_buyer_profile', JSON.stringify(profileData))
    setProfileSavedMsg('🎉 常用寄件資料已成功儲存！')
    setTimeout(() => setProfileSavedMsg(''), 4000)
  }

  const checkUserSession = () => {
    try {
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search)
        const userParam = urlParams.get('line_user')
        if (userParam) {
          const parsedUser = JSON.parse(decodeURIComponent(userParam))
          saveUserSession(parsedUser)
          window.history.replaceState(null, '', window.location.pathname)
          return
        }
      }
      const saved = localStorage.getItem('fish_line_user')
      if (saved) setLineUser(JSON.parse(saved))
    } catch (e) {
      console.error(e)
    }
  }

  const saveUserSession = (user: LineUser) => {
    localStorage.setItem('fish_line_user', JSON.stringify(user))
    setLineUser(user)
  }

  const handleLineLogin = () => {
    const channelId = '2011277163'
    const redirectUri = encodeURIComponent('https://a-fish.vercel.app/api/auth/line/callback')
    const state = Math.random().toString(36).substring(2, 15)
    window.location.href = `https://access.line.me/oauth2/v2.1/authorize?response_type=code&client_id=${channelId}&redirect_uri=${redirectUri}&state=${state}&scope=profile%20openid`
  }

  const handleLineLogout = () => {
    localStorage.removeItem('fish_line_user')
    setLineUser(null)
    setCart([])
    setMemberModalOpen(false)
    setOrdersModalOpen(false)
  }

  const fetchMyOrders = async (buyerLine: string) => {
    const { data } = await supabase.from('orders').select('*').eq('line_name', buyerLine).order('created_at', { ascending: false })
    if (data) setMyOrders(data)
  }

  const openMemberCenter = () => {
    setMemberTab('profile')
    setMemberModalOpen(true)
  }

  const openMyOrdersModal = () => {
    if (lineUser) fetchMyOrders(lineUser.displayName)
    setOrdersModalOpen(true)
  }

  const fetchBatchesAndProducts = async () => {
    setLoading(true)
    try {
      const { data: batchData } = await supabase.from('batches').select('*').order('created_at', { ascending: false })
      let activeBatchIds: string[] = []
      if (batchData && batchData.length > 0) {
        setBatches(batchData)
        activeBatchIds = batchData.filter(b => !b.status || b.status === 'active').map(b => b.id)
      }

      const { data: productData, error } = await supabase.from('products').select('*').eq('is_active', true).order('created_at', { ascending: false })
      if (error) throw error
      if (productData) {
        const validProducts = productData.filter(p => !p.batch_id || activeBatchIds.includes(p.batch_id))
        setProducts(validProducts)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const getProductMainCategory = (p: Product): 'overseas' | 'selected' => {
    if (p.main_category) return p.main_category
    if (p.category === 'flash' || p.category === 'LIVE' || p.category === 'batch' || p.category === 'GENERAL') return 'overseas'
    return 'overseas'
  }

  const getProductSubCategory = (p: Product): string => {
    if (p.sub_category) return p.sub_category
    if (p.category === 'flash' || p.category === 'LIVE') return 'limited'
    if (p.category === 'batch' || p.category === 'GENERAL') return 'international'
    return 'limited'
  }

  const getBatchBadgeWithFlag = (batchId?: string) => {
    const batch = batches.find(b => b.id === batchId)
    const name = batch ? batch.name : '各國連線'
    if (/[\u{1F1E6}-\u{1F1FF}]{2}/u.test(name)) return name
    if (name.includes('美國') || name.includes('美')) return `🇺🇸 ${name}`
    if (name.includes('韓國') || name.includes('韓')) return `🇰🇷 ${name}`
    if (name.includes('日本') || name.includes('日')) return `🇯🇵 ${name}`
    if (name.includes('香港') || name.includes('港')) return `🇭🇰 ${name}`
    if (name.includes('英國') || name.includes('英')) return `🇬🇧 ${name}`
    if (name.includes('泰國') || name.includes('泰')) return `🇹🇭 ${name}`
    return `🌍 ${name}`
  }

  const isSoldOut = (p: Product) => p.status === 'sold_out' || p.status === 'SOLDOUT' || p.stock === 0

  // 🌟 統一解析規格物件（包含規格名稱與專屬價格）
  const extractVariantObjects = (product: Product): ProductVariant[] => {
    if (Array.isArray(product.variants) && product.variants.length > 0) {
      return product.variants
        .map((v) => {
          if (typeof v === 'string') return { name: v }
          return {
            name: v.name,
            price: v.price !== undefined && v.price !== null && String(v.price) !== '' ? Number(v.price) : undefined,
            cost: v.cost !== undefined && v.cost !== null && String(v.cost) !== '' ? Number(v.cost) : undefined
          }
        })
        .filter(v => Boolean(v.name))
    }
    if (product.spec && !product.spec.includes('_ITEM')) {
      return product.spec
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name }))
    }
    return []
  }

  // 🌟 根據當前選中的規格，動態計算顯示與結帳售價
  const getEffectivePrice = (product: Product, variantName?: string): number => {
    const variantObjs = extractVariantObjects(product)
    if (variantObjs.length === 0) return product.price

    const targetName = variantName || selectedVariants[product.id] || variantObjs[0].name
    const matched = variantObjs.find(v => v.name === targetName)
    if (matched && matched.price !== undefined && !isNaN(matched.price)) {
      return matched.price
    }
    return product.price
  }

  const getProductImages = (p: Product): string[] => {
    if (Array.isArray(p.image_urls) && p.image_urls.length > 0) return p.image_urls.filter(Boolean)
    if (p.image_url) return [p.image_url]
    return []
  }

  const isBatchEnded = (batchId?: string | null) => {
    if (!batchId) return false
    const batch = batches.find(b => b.id === batchId)
    return batch ? batch.status === 'ended' : false
  }

  const availableProducts = products.filter(p => !isSoldOut(p))

  const countOverseasLimited = availableProducts.filter(p => getProductMainCategory(p) === 'overseas' && getProductSubCategory(p) === 'limited').length
  const countOverseasInternational = availableProducts.filter(p => getProductMainCategory(p) === 'overseas' && getProductSubCategory(p) === 'international').length
  const countSelectedAmbient = availableProducts.filter(p => getProductMainCategory(p) === 'selected' && getProductSubCategory(p) === 'ambient').length
  const countSelectedRefrigerated = availableProducts.filter(p => getProductMainCategory(p) === 'selected' && getProductSubCategory(p) === 'refrigerated').length
  const countSelectedFrozen = availableProducts.filter(p => getProductMainCategory(p) === 'selected' && getProductSubCategory(p) === 'frozen').length

  const filteredProducts = availableProducts.filter((p) => {
    const mCat = getProductMainCategory(p)
    const sCat = getProductSubCategory(p)
    return mCat === mainTab && sCat === subTab
  })

  const displayedProducts = selectedBatchId === 'ALL' ? filteredProducts : filteredProducts.filter((p) => p.batch_id === selectedBatchId)

  const availableBatches = batches.filter((b) => {
    if (b.status === 'ended') return false
    const count = availableProducts.filter((p) => p.batch_id === b.id && getProductMainCategory(p) === mainTab).length
    return count > 0
  })

  const handleMainTabChange = (tab: 'overseas' | 'selected') => {
    setMainTab(tab)
    setSelectedBatchId('ALL')
    if (tab === 'overseas') setSubTab('limited')
    else if (tab === 'selected') setSubTab('ambient')
  }

  const addToCart = async (product: Product) => {
    if (!lineUser) {
      setShowLoginPrompt(true)
      return
    }

    if (isBatchEnded(product.batch_id)) {
      alert('⚠️ 此批次已結束收單，無法再加入購物車！')
      return
    }

    const variantObjs = extractVariantObjects(product)
    const selectedVariant = selectedVariants[product.id] || (variantObjs.length > 0 ? variantObjs[0].name : '')
    const effectivePrice = getEffectivePrice(product, selectedVariant)
    const isLive = getProductSubCategory(product) === 'limited'
    const batch = batches.find((b) => b.id === product.batch_id)
    const images = getProductImages(product)
    const batchIdVal = product.batch_id || null
    const batchNameVal = batch ? batch.name : (getProductMainCategory(product) === 'selected' ? (getProductSubCategory(product) === 'ambient' ? '常溫好物' : getProductSubCategory(product) === 'refrigerated' ? '冷藏好物' : '冷凍好物') : '限時下單')
    const imgUrlVal = images.length > 0 ? images[0] : null

    if (cart.length > 0) {
      const existingBatchId = cart[0].batch_id || 'DEFAULT'
      const currentBatchId = batchIdVal || 'DEFAULT'

      if (existingBatchId !== currentBatchId) {
        const confirmReplace = confirm(
          `⚠️ 結帳限制提醒：\n\n您的購物車中已有其他批次／分類的商品（${cart[0].batch_name}）。\n不同批次會各自獨立為不同的訂單，無法在同一車合併結帳！\n\n是否要清空目前購物車，改為加入此新批次的商品？`
        )
        if (!confirmReplace) return

        try {
          await supabase.from('cart_items').delete().eq('user_id', lineUser.userId)
          setCart([])
        } catch (err) {
          console.error(err)
          return
        }
      }
    }

    try {
      let query = supabase.from('cart_items').select('*').eq('user_id', lineUser.userId).eq('product_id', product.id)
      if (selectedVariant) query = query.eq('selected_variant', selectedVariant)
      else query = query.is('selected_variant', null)

      const { data: existing } = await query

      if (existing && existing.length > 0) {
        const target = existing[0]
        await supabase.from('cart_items').update({ quantity: target.quantity + 1, price: effectivePrice }).eq('id', target.id)
      } else {
        await supabase.from('cart_items').insert([{
          user_id: lineUser.userId,
          product_id: product.id,
          product_name: product.name,
          price: effectivePrice,
          quantity: 1,
          selected_variant: selectedVariant || null,
          image_url: imgUrlVal,
          batch_id: batchIdVal,
          batch_name: batchNameVal
        }])
      }
      fetchCloudCart(lineUser.userId)
    } catch (err) {
      console.error(err)
      alert('加入購物車失敗')
    }

    setActiveDetailProduct(null)
    setAddedItemModal({ name: product.name, variant: selectedVariant, price: effectivePrice, isLive })
  }

  const updateQuantity = async (cartItemId: string, delta: number) => {
    const targetItem = cart.find(i => i.id === cartItemId)
    if (!targetItem || !lineUser) return

    const newQty = targetItem.quantity + delta
    try {
      if (newQty <= 0) await supabase.from('cart_items').delete().eq('id', cartItemId)
      else await supabase.from('cart_items').update({ quantity: newQty }).eq('id', cartItemId)
      fetchCloudCart(lineUser.userId)
    } catch (err) {
      console.error(err)
    }
  }

  const itemsSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const shippingFee = (isFreeShippingAllSetting || itemsSubtotal >= thresholdSetting || itemsSubtotal === 0) ? 0 : shippingFeeSetting
  const totalPrice = itemsSubtotal + shippingFee
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0)

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!lineUser) {
      setShowLoginPrompt(true)
      return
    }
    if (cart.length === 0) return alert('購物車是空的！')

    for (const item of cart) {
      if (isBatchEnded(item.batch_id)) {
        alert(`⚠️ 抱歉，「${item.batch_name}」批次已結束收單，無法送出訂單！`)
        return
      }
    }

    const uniqueBatches = Array.from(new Set(cart.map(item => item.batch_id || 'DEFAULT')))
    if (uniqueBatches.length > 1) {
      alert('⚠️ 結帳失敗：不同批次的商品會自動拆分出不同的訂單，請分開結帳！')
      return
    }

    const currentLineName = lineUser.displayName
    setSubmitting(true)

    try {
      const groupedByBatch: Record<string, CartItem[]> = {}
      cart.forEach((item) => {
        const bId = item.batch_id || 'DEFAULT'
        if (!groupedByBatch[bId]) groupedByBatch[bId] = []
        groupedByBatch[bId].push(item)
      })

      const batchKeys = Object.keys(groupedByBatch)

      for (const bId of batchKeys) {
        const batchItems = groupedByBatch[bId]
        const batchName = batchItems[0].batch_name || '連線訂單'

        let query = supabase.from('orders').select('*').eq('line_name', currentLineName).eq('status', 'pending_buy')
        if (bId !== 'DEFAULT') query = query.eq('batch_id', bId)
        else query = query.is('batch_id', null)

        const { data: existingOrders } = await query

        if (existingOrders && existingOrders.length > 0) {
          const targetOrder = existingOrders[0]
          const existingItems = Array.isArray(targetOrder.items) ? targetOrder.items : []

          batchItems.forEach((newItem) => {
            const foundIndex = existingItems.findIndex(
              (ei: any) => ei.id === newItem.productId && ei.selectedVariant === (newItem.selectedVariant || '')
            )
            if (foundIndex > -1) {
              existingItems[foundIndex].quantity = (existingItems[foundIndex].quantity || 1) + newItem.quantity
              existingItems[foundIndex].price = newItem.price
            } else {
              existingItems.push({
                id: newItem.productId,
                batch_id: newItem.batch_id || '',
                batch_name: newItem.batch_name || '',
                name: newItem.name,
                selectedVariant: newItem.selectedVariant || '',
                price: newItem.price,
                quantity: newItem.quantity,
                status: 'pending',
                type: newItem.isLive ? '限時下單' : '商品品項'
              })
            }
          })

          const newSubtotal = existingItems.filter((it: any) => it.status !== 'failed').reduce((sum: number, it: any) => sum + (it.price * (it.quantity || 1)), 0)
          const newShipping = (isFreeShippingAllSetting || newSubtotal >= thresholdSetting) ? 0 : shippingFeeSetting
          const newTotalAmount = newSubtotal + newShipping

          await supabase.from('orders').update({ 
            items: existingItems, 
            total_amount: newTotalAmount, 
            total_price: newTotalAmount,
            line_id: lineUser.userId
          }).eq('id', targetOrder.id)
        } else {
          const batchSubtotal = batchItems.reduce((s, it) => s + it.price * it.quantity, 0)
          const batchShipping = (isFreeShippingAllSetting || batchSubtotal >= thresholdSetting) ? 0 : shippingFeeSetting
          const batchTotal = batchSubtotal + batchShipping

          const formattedItems = batchItems.map((item) => ({
            id: item.productId,
            batch_id: item.batch_id || '',
            batch_name: item.batch_name || '',
            name: item.name,
            selectedVariant: item.selectedVariant || '',
            price: item.price,
            quantity: item.quantity,
            status: 'pending',
            type: item.isLive ? '限時下單' : '商品品項'
          }))

          const orderNo = `ORD-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`

          await supabase.from('orders').insert([{
            order_no: orderNo,
            batch_id: bId !== 'DEFAULT' ? bId : null,
            line_name: currentLineName,
            line_id: lineUser.userId,
            buyer_name: currentLineName,
            customer_name: currentLineName,
            note: `${batchName}`,
            buyer_phone: '待結帳確認',
            customer_phone: '待結帳確認',
            store_name: '待結帳確認',
            store_info: '待結帳確認',
            total_amount: batchTotal,
            total_price: batchTotal,
            status: 'pending_buy',
            pay_status: 'unpaid',
            ship_status: 'preparing',
            items: formattedItems
          }])
        }
      }

      await supabase.from('cart_items').delete().eq('user_id', lineUser.userId)
      setCart([])
      setIsCartOpen(false)
      setOrderSuccess({ lineName: currentLineName, total: totalPrice, count: totalCount, batchCount: batchKeys.length })
    } catch (err: any) {
      console.error(err)
      alert('登記失敗：' + (err.message || '請稍後再試'))
    } finally {
      setSubmitting(false)
    }
  }

  const open711Map = () => {
    const callbackUrl = encodeURIComponent('https://a-fish.vercel.app/api/emap/callback')
    const emapUrl = `https://emap.presco.com.tw/c2cemap.ashx?eshopid=001&showtype=1&tempvar=&url=${callbackUrl}`
    window.open(emapUrl, '711_emap', 'width=1000,height=680,toolbar=no,menubar=no,scrollbars=yes')
  }

  const handleSelectCouponToApply = (groupKey: string, coupon: any, subtotal: number) => {
    if (subtotal < Number(coupon.min_spend)) {
      alert(`此優惠券需消費滿 NT$ ${coupon.min_spend} 方可使用！`)
      return
    }
    setAppliedCoupons(prev => ({
      ...prev,
      [groupKey]: { id: coupon.id, code: coupon.code, discount: Number(coupon.discount_amount) }
    }))
    alert(`🎉 成功套用優惠券「${coupon.code}」，折抵 NT$ ${coupon.discount_amount}！`)
  }

  const handleReportPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payModalBatch || !lineUser) return

    if (!bankLast5.trim() || !shippingName.trim() || !shippingPhone.trim() || !shippingStore.trim()) {
      alert('請完整填寫所有必填欄位！')
      return
    }
    if (bankLast5.trim().length !== 5) {
      alert('匯款帳號後五碼必須剛好為 5 個數字！')
      return
    }
    if (shippingPhone.trim().length !== 10 || !shippingPhone.trim().startsWith('09')) {
      alert('手機號碼格式錯誤！必須為 10 碼且以 09 開頭。')
      return
    }

    const profileData = { name: shippingName.trim(), phone: shippingPhone.trim(), store: shippingStore.trim() }
    try {
      localStorage.setItem('fish_buyer_profile', JSON.stringify(profileData))
    } catch (err) {
      console.error(err)
    }

    setSavedName(shippingName.trim())
    setSavedPhone(shippingPhone.trim())
    setSavedStore(shippingStore.trim())

    setReportingPay(true)
    try {
      const couponInfo = payModalBatch.couponCode ? ` (優惠券: ${payModalBatch.couponCode}, 折抵: ${payModalBatch.discountAmount})` : ''
      const { error } = await supabase
        .from('orders')
        .update({
          pay_status: 'reported',
          buyer_name: shippingName.trim(),
          customer_name: shippingName.trim(),
          buyer_phone: shippingPhone.trim(),
          customer_phone: shippingPhone.trim(),
          store_name: shippingStore.trim(),
          store_info: shippingStore.trim(),
          total_amount: payModalBatch.amount,
          total_price: payModalBatch.amount,
          note: `${payModalBatch.batch_name} (已匯款末5碼: ${bankLast5.trim()})${couponInfo}`
        })
        .in('id', payModalBatch.orderIds)

      if (error) throw error

      try {
        await fetch('/api/line/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'payment_reported',
            lineName: lineUser.displayName,
            batchName: payModalBatch.batch_name,
            amount: payModalBatch.amount,
            bankLast5: bankLast5.trim(),
            storeName: shippingStore.trim()
          })
        })
      } catch (notifyErr) {
        console.error('LINE 通知發送失敗:', notifyErr)
      }

      if (payModalBatch.couponId) {
        await supabase
          .from('user_coupons')
          .delete()
          .eq('user_id', lineUser.userId)
          .eq('coupon_id', payModalBatch.couponId)

        await fetchMyClaimedCoupons(lineUser.userId)
      }

      alert('匯款與 7-11 寄件資料已成功送出！')
      setPayModalBatch(null)
      setBankLast5('')
      setShippingName('')
      setShippingPhone('')
      setShippingStore('')
      if (lineUser) fetchMyOrders(lineUser.displayName)
    } catch (err: any) {
      console.error(err)
      alert(`送出失敗：${err.message || '請稍後再試'}`)
    } finally {
      setReportingPay(false)
    }
  }

  const groupBuyerOrders = () => {
    const grouped: Record<string, {
      uniqueKey: string
      batch_name: string
      orderIds: string[]
      items_subtotal: number
      shipping_fee: number
      discount_amount: number
      coupon_code: string
      total_amount: number
      latest_time: string
      isCompleted: boolean
      isShipped: boolean
      isShipping: boolean
      pay_status: string
      overallState: 'pending_buy' | 'ready_to_pay' | 'reported' | 'paid' | 'shipped' | 'completed' | 'all_failed'
      items: { name: string; variant?: string; price: number; quantity: number; status: string }[]
    }> = {}

    myOrders.forEach((ord) => {
      const uniqueGroupKey = ord.batch_id || ord.note?.split(' (')[0] || ord.id

      let bName = ord.note?.split(' (')[0] || '連線訂單'
      if (ord.batch_id) {
        const found = batches.find(b => b.id === ord.batch_id)
        if (found) bName = found.name
      }

      let parsedCouponCode = ''
      let parsedDiscount = 0
      if (ord.note && ord.note.includes('折抵:')) {
        try {
          const matchCode = ord.note.match(/優惠券:\s*([^,]+)/)
          const matchDisc = ord.note.match(/折抵:\s*([0-9]+)/)
          if (matchCode) parsedCouponCode = matchCode[1].trim()
          if (matchDisc) parsedDiscount = Number(matchDisc[1]) || 0
        } catch (e) {
          console.error(e)
        }
      }

      if (!grouped[uniqueGroupKey]) {
        grouped[uniqueGroupKey] = {
          uniqueKey: uniqueGroupKey,
          batch_name: bName,
          orderIds: [ord.id],
          items_subtotal: 0,
          shipping_fee: 0,
          discount_amount: parsedDiscount,
          coupon_code: parsedCouponCode,
          total_amount: 0,
          latest_time: ord.created_at,
          isCompleted: false,
          isShipped: false,
          isShipping: false,
          pay_status: ord.pay_status || 'unpaid',
          overallState: 'pending_buy',
          items: []
        }
      } else {
        if (!grouped[uniqueGroupKey].orderIds.includes(ord.id)) {
          grouped[uniqueGroupKey].orderIds.push(ord.id)
        }
        if (parsedDiscount > grouped[uniqueGroupKey].discount_amount) {
          grouped[uniqueGroupKey].discount_amount = parsedDiscount
          grouped[uniqueGroupKey].coupon_code = parsedCouponCode
        }
      }

      if (ord.items && Array.isArray(ord.items)) {
        ord.items.forEach((it: any) => {
          const itStatus = it.status || 'pending'
          const sampleOrd = myOrders.find(o => ord.id === o.id)
          const shipStatus = sampleOrd?.status
          const isShippingOrLater = shipStatus === 'shipped' || shipStatus === 'completed'

          if (isShippingOrLater && itStatus === 'failed') return

          grouped[uniqueGroupKey].items.push({
            name: it.name,
            variant: it.selectedVariant,
            price: it.price,
            quantity: it.quantity || 1,
            status: itStatus
          })
        })
      }
    })

    Object.values(grouped).forEach((g) => {
      g.items_subtotal = g.items.filter(i => i.status !== 'failed').reduce((sum, i) => sum + (i.price * i.quantity), 0)

      let currentShipping = 0
      if (g.items_subtotal > 0) {
        if (!isFreeShippingAllSetting && g.items_subtotal < thresholdSetting) {
          currentShipping = shippingFeeSetting
        }
      }
      g.shipping_fee = currentShipping

      const activeApplied = appliedCoupons[g.uniqueKey]
      const discount = activeApplied ? activeApplied.discount : (g.pay_status !== 'unpaid' ? g.discount_amount : 0)
      const cCode = activeApplied ? activeApplied.code : (g.pay_status !== 'unpaid' ? g.coupon_code : '')

      g.discount_amount = discount
      g.coupon_code = cCode
      g.total_amount = Math.max(0, g.items_subtotal + currentShipping - discount)

      const sampleOrd = myOrders.find(o => g.orderIds.includes(o.id))
      const payStatus = sampleOrd?.pay_status
      const shipStatus = sampleOrd?.status
      g.pay_status = payStatus || 'unpaid'

      const targetBatch = batches.find(b => b.id === sampleOrd?.batch_id || b.name === g.batch_name)
      const isBatchEnded = targetBatch ? targetBatch.status === 'ended' : true
      const allFailed = g.items.length > 0 && g.items.every(i => i.status === 'failed')

      if (shipStatus === 'completed') {
        g.overallState = 'completed'
        g.isCompleted = true
      } else if (shipStatus === 'shipped') {
        g.overallState = 'shipped'
        g.isShipped = true
      } else if (payStatus === 'paid') {
        g.overallState = 'paid'
        g.isShipping = true
      } else if (payStatus === 'reported') {
        g.overallState = 'reported'
      } else if (allFailed) {
        g.overallState = 'all_failed'
      } else if (isBatchEnded) {
        g.overallState = 'ready_to_pay'
      } else {
        g.overallState = 'pending_buy'
      }
    })

    return Object.values(grouped)
  }

  const allBuyerGroupedOrders = groupBuyerOrders()
  const activeBuyerOrders = allBuyerGroupedOrders.filter(g => !g.isCompleted && !g.isShipped && !g.isShipping)
  const shippingBuyerOrders = allBuyerGroupedOrders.filter(g => g.isShipping && !g.isShipped && !g.isCompleted)
  const shippedBuyerOrders = allBuyerGroupedOrders.filter(g => g.isShipped && !g.isCompleted)
  const completedBuyerOrders = allBuyerGroupedOrders.filter(g => g.isCompleted)

  const displayedBuyerOrders = 
    buyerOrderTab === 'active' 
      ? activeBuyerOrders 
      : buyerOrderTab === 'shipping' 
      ? shippingBuyerOrders 
      : buyerOrderTab === 'shipped'
      ? shippedBuyerOrders
      : completedBuyerOrders

  if (orderSuccess) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#3E362E] flex items-center justify-center p-6">
        <div className="bg-white border border-[#EAE3D9] p-8 rounded-3xl max-w-sm w-full text-center shadow-[0_12px_32px_rgba(62,54,46,0.08)] space-y-4">
          <div className="w-16 h-16 bg-[#EBF2EE] border border-[#C5D8CE] rounded-full flex items-center justify-center mx-auto text-[#5A7D6C]">
            <CheckCircle className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-[#3E362E]">🎉 登記成功！</h2>
          <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#EAE3D9] text-sm text-left space-y-2 font-mono">
            <p className="text-[#8C7D70]">登記帳號：<span className="text-[#8C6239] font-bold">{orderSuccess.lineName}</span></p>
            <p className="text-[#8C7D70]">連線條數：<span className="text-[#3E362E] font-semibold">{orderSuccess.batchCount} 條連線</span></p>
            <p className="text-[#8C7D70]">本次品項：<span className="text-[#3E362E] font-semibold">{orderSuccess.count} 件</span></p>
            <p className="text-[#8C7D70]">預計總額：<span className="text-[#5A7D6C] font-bold">NT$ {orderSuccess.total.toLocaleString()}</span></p>
          </div>
          <button onClick={() => setOrderSuccess(null)} className="w-full py-3.5 bg-[#8C6239] hover:bg-[#734F2C] text-white font-bold rounded-xl transition text-sm cursor-pointer shadow-sm">
            繼續逛逛其他好物
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#3E362E] p-4 md:p-8 selection:bg-[#E6DCD1] selection:text-[#3E362E]">
      <div className="max-w-6xl mx-auto space-y-6">
         
        {announcement && (
          <div className="bg-[#F4ECE1] border border-[#E2D3C1] rounded-2xl px-4 py-3 flex items-center gap-3 text-[#785330] text-xs md:text-sm font-bold shadow-xs">
            <Megaphone className="w-4 h-4 text-[#A67649] flex-shrink-0 animate-bounce" />
            <span className="leading-relaxed">{announcement}</span>
          </div>
        )}

        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#EAE3D9] pb-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-[#4A3B32] flex items-center gap-2">
              一条魚選物所
            </h1>
            <p className="text-xs md:text-sm text-[#8C7D70] mt-1 flex items-center gap-1.5 font-medium">
              <Truck className="w-4 h-4 text-[#A67649]" /> 海外代購與嚴選好物團購
            </p>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {lineUser ? (
              <div className="flex items-center gap-3 bg-white border border-[#EAE3D9] p-2 pr-4 rounded-2xl shadow-[0_2px_10px_rgba(62,54,46,0.04)]">
                {lineUser.pictureUrl ? (
                  <img src={lineUser.pictureUrl} alt={lineUser.displayName} className="w-8 h-8 rounded-full object-cover border border-[#D5C7B8]" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#F3ECE4] text-[#8C6239] flex items-center justify-center font-bold text-sm">{lineUser.displayName[0]}</div>
                )}
                 
                <button onClick={openMemberCenter} className="text-left group cursor-pointer">
                  <span className="text-sm font-bold text-[#3E362E] block max-w-[110px] truncate group-hover:text-[#8C6239] transition">{lineUser.displayName}</span>
                  <span className="text-xs text-[#8C6239] font-medium">會員中心 ›</span>
                </button>

                <button onClick={handleLineLogout} className="text-[#A89B8E] hover:text-[#C86D51] pl-2.5 border-l border-[#EAE3D9] ml-1 cursor-pointer transition" title="登出">
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button onClick={() => setShowLoginPrompt(true)} className="flex items-center gap-2 bg-[#06C755] hover:bg-[#05b34c] text-white px-4 py-2.5 rounded-2xl text-sm font-bold transition shadow-sm cursor-pointer">
                <MessageSquare className="w-4 h-4 fill-white" />
                <span>登入 LINE</span>
              </button>
            )}

            <button
              onClick={() => {
                if (!lineUser) setShowLoginPrompt(true)
                else setIsCartOpen(true)
              }}
              className="relative flex items-center gap-2 bg-white hover:bg-[#F5EFE8] border border-[#DFD5C9] text-[#5C4938] px-4 py-2.5 rounded-2xl text-sm font-bold transition shadow-[0_2px_10px_rgba(62,54,46,0.04)] cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 text-[#8C6239]" />
              <span>購物車</span>
              {totalCount > 0 && <span className="bg-[#8C6239] text-white text-xs px-2 py-0.5 rounded-full font-bold">{totalCount}</span>}
            </button>
          </div>
        </header>

        {/* 奶油燕麥風歡迎橫幅 */}
        {lineUser ? (
          <div className="bg-gradient-to-r from-[#F5EFE8] via-white to-[#F9F6F2] border border-[#E5DDD3] rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0_4px_20px_rgba(62,54,46,0.03)]">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EFE6DC] border border-[#DFD2C3] flex items-center justify-center text-[#8C6239]">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm md:text-base font-bold text-[#3E362E] flex items-center gap-2">🎉 歡迎回來，<span className="text-[#8C6239]">{lineUser.displayName}</span>！</p>
              </div>
            </div>
            <button onClick={openMyOrdersModal} className="text-xs md:text-sm bg-white hover:bg-[#F3ECE4] border border-[#DFD2C3] text-[#6B533B] px-4 py-2 rounded-xl font-bold transition whitespace-nowrap self-end sm:self-auto cursor-pointer shadow-2xs">
              查看我的訂單 ›
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#E5DDD3] rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0_4px_20px_rgba(62,54,46,0.03)]">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#F4ECE1] border border-[#E2D3C1] flex items-center justify-center text-[#A67649]">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm md:text-base font-bold text-[#3E362E]">您尚未綁定 LINE 帳號</p>
              </div>
            </div>
            <button onClick={() => setShowLoginPrompt(true)} className="text-xs md:text-sm bg-[#06C755] hover:bg-[#05b34c] text-white px-4 py-2.5 rounded-2xl font-bold transition flex items-center gap-1.5 shadow-sm whitespace-nowrap self-end sm:self-auto cursor-pointer">
              <MessageSquare className="w-4 h-4 fill-white" /> 立即使用 LINE 一鍵綁定
            </button>
          </div>
        )}

        {/* 主分類按鈕 */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => handleMainTabChange('overseas')}
            className={`py-4 px-6 rounded-2xl font-black text-base md:text-lg transition flex items-center justify-center gap-2.5 cursor-pointer ${
              mainTab === 'overseas' 
                ? 'bg-[#8C6239] text-white shadow-[0_8px_20px_rgba(140,98,57,0.22)]' 
                : 'bg-white text-[#7A6B5D] border border-[#EAE3D9] hover:bg-[#F5EFE8]'
            }`}
          >
            <Globe className="w-6 h-6" /> 海外代購
          </button>

          <button
            onClick={() => handleMainTabChange('selected')}
            className={`py-4 px-6 rounded-2xl font-black text-base md:text-lg transition flex items-center justify-center gap-2.5 cursor-pointer ${
              mainTab === 'selected' 
                ? 'bg-[#5A7D6C] text-white shadow-[0_8px_20px_rgba(90,125,108,0.22)]' 
                : 'bg-white text-[#7A6B5D] border border-[#EAE3D9] hover:bg-[#F5EFE8]'
            }`}
          >
            <Box className="w-6 h-6" /> 嚴選好物
          </button>
        </div>

        {/* 第二層子分類按鈕 */}
        {mainTab === 'overseas' && (
          <div className="flex gap-3 bg-[#F2ECE4] p-2 rounded-2xl border border-[#E5DDD3]">
            <button
              onClick={() => setSubTab('limited')}
              className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                subTab === 'limited' ? 'bg-[#C86D51] text-white shadow-sm' : 'text-[#7A6B5D] hover:text-[#3E362E]'
              }`}
            >
              <Clock className="w-4 h-4" /> 限時下單 ({countOverseasLimited})
            </button>
            <button
              onClick={() => setSubTab('international')}
              className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                subTab === 'international' ? 'bg-[#8C6239] text-white shadow-sm' : 'text-[#7A6B5D] hover:text-[#3E362E]'
              }`}
            >
              <Globe className="w-4 h-4" /> 各國連線 ({countOverseasInternational})
            </button>
          </div>
        )}

        {mainTab === 'selected' && (
          <div className="flex gap-2 bg-[#F2ECE4] p-2 rounded-2xl border border-[#E5DDD3] overflow-x-auto">
            <button
              onClick={() => setSubTab('ambient')}
              className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                subTab === 'ambient' ? 'bg-[#5A7D6C] text-white shadow-sm' : 'text-[#7A6B5D] hover:text-[#3E362E]'
              }`}
            >
              <Box className="w-4 h-4" /> 常溫 ({countSelectedAmbient})
            </button>
            <button
              onClick={() => setSubTab('refrigerated')}
              className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                subTab === 'refrigerated' ? 'bg-[#C48B45] text-white shadow-sm' : 'text-[#7A6B5D] hover:text-[#3E362E]'
              }`}
            >
              <Flame className="w-4 h-4" /> 冷藏 ({countSelectedRefrigerated})
            </button>
            <button
              onClick={() => setSubTab('frozen')}
              className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                subTab === 'frozen' ? 'bg-[#5B879E] text-white shadow-sm' : 'text-[#7A6B5D] hover:text-[#3E362E]'
              }`}
            >
              <Snowflake className="w-4 h-4" /> 冷凍 ({countSelectedFrozen})
            </button>
          </div>
        )}

        {/* 批次篩選 */}
        {mainTab === 'overseas' && subTab === 'international' && availableBatches.length > 0 && (
          <div className="flex gap-2.5 pb-2 overflow-x-auto">
            <button onClick={() => setSelectedBatchId('ALL')} className={`px-4 py-2 rounded-xl text-xs md:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${selectedBatchId === 'ALL' ? 'bg-[#3E362E] text-[#FAF8F5] shadow-xs' : 'bg-white text-[#7A6B5D] hover:text-[#3E362E] border border-[#EAE3D9]'}`}>
              全部國家 ({filteredProducts.length})
            </button>
            {availableBatches.map((b) => {
              const count = filteredProducts.filter((p) => p.batch_id === b.id).length
              return (
                <button key={b.id} onClick={() => setSelectedBatchId(b.id)} className={`px-4 py-2 rounded-xl text-xs md:text-sm font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${selectedBatchId === b.id ? 'bg-[#3E362E] text-[#FAF8F5] shadow-xs' : 'bg-white text-[#7A6B5D] hover:text-[#3E362E] border border-[#EAE3D9]'}`}>
                  {getBatchBadgeWithFlag(b.id)} ({count})
                </button>
              )
            })}
          </div>
        )}

        {loading ? (
          <p className="text-[#8C7D70] py-16 text-center text-sm md:text-base">載入選物中...</p>
        ) : displayedProducts.length === 0 ? (
          <div className="bg-white/70 border border-dashed border-[#DFD5C9] rounded-3xl p-16 text-center text-[#8C7D70] text-sm md:text-base">
            📦 目前這個分類底下還沒有上架商品喔！
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedProducts.map((product) => {
              const isLive = getProductSubCategory(product) === 'limited'
              const variantObjs = extractVariantObjects(product)
              const currentSelected = selectedVariants[product.id] || (variantObjs.length > 0 ? variantObjs[0].name : '')
              const displayPrice = getEffectivePrice(product, currentSelected)
              const images = getProductImages(product)

              return (
                <div key={product.id} className="bg-white border border-[#EAE3D9] rounded-3xl p-5 flex flex-col justify-between hover:border-[#D5C7B8] hover:shadow-[0_12px_28px_rgba(62,54,46,0.07)] transition duration-300 space-y-4 shadow-[0_4px_16px_rgba(62,54,46,0.03)] relative overflow-hidden">
                  <div className="absolute top-3.5 right-3.5 z-10">
                    {isLive ? (
                      <span className="flex items-center gap-1.5 bg-[#FDF2EE]/95 border border-[#F1C5B8] text-[#C86D51] text-xs font-bold px-3 py-1 rounded-full backdrop-blur-md shadow-2xs">
                        <span className="w-2 h-2 rounded-full bg-[#C86D51] animate-ping" />
                        限時下單
                      </span>
                    ) : product.batch_id ? (
                      <span className="bg-[#FAF8F5]/95 text-[#5C4938] text-xs font-bold px-3 py-1 rounded-full border border-[#E2D8CC] backdrop-blur-md shadow-2xs">{getBatchBadgeWithFlag(product.batch_id)}</span>
                    ) : (
                      <span className="bg-[#EBF2EE]/95 text-[#5A7D6C] text-xs font-bold px-3 py-1 rounded-full border border-[#C5D8CE] backdrop-blur-md shadow-2xs">
                        {getProductSubCategory(product) === 'ambient' ? '常溫好物' : getProductSubCategory(product) === 'refrigerated' ? '冷藏好物' : '冷凍好物'}
                      </span>
                    )}
                  </div>

                  <div className="cursor-pointer group" onClick={() => { setActiveDetailProduct(product); setCurrentImageIndex(0); }}>
                    {images.length > 0 ? (
                      <div className="relative overflow-hidden rounded-2xl mb-3.5 bg-[#F5EFE8]">
                        <img src={images[0]} alt={product.name} className="w-full h-52 object-cover group-hover:scale-105 transition duration-500" />
                        {images.length > 1 && <span className="absolute bottom-2.5 left-2.5 bg-[#3E362E]/75 text-white text-[10px] px-2.5 py-0.5 rounded-full backdrop-blur-sm flex items-center gap-1"><ImageIcon className="w-3 h-3" /> {images.length} 張照片</span>}
                        <div className="absolute inset-0 bg-[#3E362E]/25 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1.5">
                          <Info className="w-4 h-4 text-[#FAF8F5]" /> 點擊查看商品說明
                        </div>
                      </div>
                    ) : (
                      <div className="w-full h-44 bg-[#F5EFE8] rounded-2xl mb-3.5 flex items-center justify-center text-[#9E8E7E] text-sm font-medium">
                        🐟 一条魚嚴選
                      </div>
                    )}
                    <h3 className="font-bold text-[#3E362E] text-lg pr-16 leading-snug group-hover:text-[#8C6239] transition">{product.name}</h3>
                    {product.description && <p className="text-xs text-[#8C7D70] mt-1.5 line-clamp-2 leading-relaxed">{product.description}</p>}
                  </div>

                  <div>
                    {variantObjs.length > 0 && (
                      <div className="mt-3">
                        <span className="text-xs text-[#7A6B5D] block mb-2 font-medium">選擇規格：</span>
                        <div className="flex flex-wrap gap-2">
                          {variantObjs.map((v) => {
                            const isSelected = currentSelected === v.name
                            return (
                              <button
                                key={v.name}
                                type="button"
                                onClick={() => setSelectedVariants((prev) => ({ ...prev, [product.id]: v.name }))}
                                className={`px-3 py-1.5 rounded-xl text-xs md:text-sm font-medium border transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#F5EFE8] border-[#8C6239] text-[#8C6239] font-bold'
                                    : 'bg-[#FAF8F5] border-[#EAE3D9] text-[#7A6B5D] hover:text-[#3E362E] hover:border-[#D5C7B8]'
                                }`}
                              >
                                {isSelected ? '✓ ' : ''}{v.name}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-3.5 border-t border-[#F0EAE1] flex items-center justify-between">
                    <div>
                      <div className="text-xs text-[#9E8E7E] font-medium">售價</div>
                      <div className="text-[#5A7D6C] font-black text-xl font-mono">NT$ {displayPrice?.toLocaleString()}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(product)}
                      className="px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold text-white shadow-xs transition-all cursor-pointer bg-[#8C6239] hover:bg-[#734F2C]"
                    >
                      + 加入購物車
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 商品細節說明彈窗 */}
      {activeDetailProduct && (
        <div className="fixed inset-0 bg-[#3E362E]/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0EAE1] pb-3">
              <h3 className="text-lg font-bold text-[#3E362E] flex items-center gap-2"><Info className="w-5 h-5 text-[#8C6239]" /> 商品詳細說明</h3>
              <button onClick={() => setActiveDetailProduct(null)} className="text-[#8C7D70] hover:text-[#3E362E] cursor-pointer p-1"><X className="w-5 h-5" /></button>
            </div>
            {(() => {
              const images = getProductImages(activeDetailProduct)
              if (images.length === 0) return <div className="w-full h-48 bg-[#FAF8F5] rounded-2xl flex items-center justify-center text-[#9E8E7E] text-sm">此商品無圖片</div>
              const currentImg = images[currentImageIndex] || images[0]
              return (
                <div className="space-y-3">
                  <div className="relative group cursor-pointer overflow-hidden rounded-2xl bg-[#FAF8F5] border border-[#EAE3D9]">
                    <img src={currentImg} alt={activeDetailProduct.name} className="w-full h-72 object-cover" onClick={() => setZoomImageSrc(currentImg)} />
                    {images.length > 1 && (
                      <>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setCurrentImageIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1)); }} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/85 hover:bg-white text-[#3E362E] p-2 rounded-full shadow-md transition cursor-pointer"><ChevronLeft className="w-5 h-5" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setCurrentImageIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1)); }} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/85 hover:bg-white text-[#3E362E] p-2 rounded-full shadow-md transition cursor-pointer"><ChevronRight className="w-5 h-5" /></button>
                        <span className="absolute top-3 left-3 bg-[#3E362E]/75 text-white text-xs px-2.5 py-1 rounded-full backdrop-blur-md font-mono">{currentImageIndex + 1} / {images.length}</span>
                      </>
                    )}
                    <div className="absolute bottom-3 right-3 bg-[#3E362E]/75 text-white text-xs px-3 py-1.5 rounded-xl backdrop-blur-md flex items-center gap-1.5 pointer-events-none">
                      <ZoomIn className="w-4 h-4 text-[#F3ECE4]" /> 點擊圖片放大檢視細節
                    </div>
                  </div>
                  {images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {images.map((img, idx) => (
                        <button key={idx} type="button" onClick={() => setCurrentImageIndex(idx)} className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 cursor-pointer transition ${currentImageIndex === idx ? 'border-[#8C6239] scale-105' : 'border-[#EAE3D9] opacity-65 hover:opacity-100'}`}>
                          <img src={img} alt={`縮圖 ${idx}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-[#3E362E]">{activeDetailProduct.name}</h2>
              <div className="text-[#5A7D6C] font-mono font-black text-2xl">
                NT$ {getEffectivePrice(activeDetailProduct)?.toLocaleString()}
              </div>
              {extractVariantObjects(activeDetailProduct).length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <span className="text-xs text-[#7A6B5D] block font-medium">選擇規格：</span>
                  <div className="flex flex-wrap gap-2">
                    {extractVariantObjects(activeDetailProduct).map((v) => {
                      const isSelected = (selectedVariants[activeDetailProduct.id] || extractVariantObjects(activeDetailProduct)[0].name) === v.name
                      return (
                        <button key={v.name} type="button" onClick={() => setSelectedVariants((prev) => ({ ...prev, [activeDetailProduct.id]: v.name }))} className={`px-3.5 py-2 rounded-xl text-xs md:text-sm font-medium border transition cursor-pointer ${isSelected ? 'bg-[#F5EFE8] border-[#8C6239] text-[#8C6239] font-bold' : 'bg-[#FAF8F5] border-[#EAE3D9] text-[#7A6B5D] hover:text-[#3E362E]'}`}>
                          {isSelected ? '✓ ' : ''}{v.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#EAE3D9] space-y-2">
                <p className="text-xs font-bold text-[#7A6B5D] flex items-center gap-1"><FileText className="w-3.5 h-3.5 text-[#8C6239]" /> 產品介紹與規格說明</p>
                <p className="text-sm text-[#3E362E] whitespace-pre-wrap leading-relaxed">{activeDetailProduct.description || '賣家尚未填寫此商品的詳細說明。'}</p>
              </div>
            </div>
            <div className="pt-2">
              <button type="button" onClick={() => addToCart(activeDetailProduct)} className="w-full py-3.5 bg-[#8C6239] hover:bg-[#734F2C] text-white font-bold rounded-2xl text-sm transition shadow-sm cursor-pointer flex items-center justify-center gap-2">
                <ShoppingCart className="w-4 h-4" /> + 加入購物車
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 其餘彈窗（放大圖片、登入、會員中心、我的訂單、結帳回報、加入提示、購物車）維持不變 */}
      {zoomImageSrc && (
        <div className="fixed inset-0 bg-[#3E362E]/90 flex items-center justify-center p-4 z-[60]" onClick={() => setZoomImageSrc(null)}>
          <button onClick={() => setZoomImageSrc(null)} className="absolute top-5 right-5 text-[#3E362E] bg-white hover:bg-[#FAF8F5] p-2.5 rounded-full shadow-lg cursor-pointer z-10"><X className="w-6 h-6" /></button>
          <img src={zoomImageSrc} alt="放大細節圖" className="max-w-full max-h-[90vh] object-contain rounded-2xl shadow-2xl" />
        </div>
      )}

      {showLoginPrompt && (
        <div className="fixed inset-0 bg-[#3E362E]/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-sm w-full p-6 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 bg-[#06C755]/10 border border-[#06C755]/25 rounded-2xl flex items-center justify-center mx-auto text-[#06C755]">
              <MessageSquare className="w-8 h-8 fill-[#06C755]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[#3E362E]">需綁定 LINE 帳號</h3>
              <p className="text-xs md:text-sm text-[#7A6B5D] leading-relaxed">本系統採 LINE 實名搶單，採購成功後將透過 LINE 官方即時通知您確認明細與結帳！</p>
            </div>
            <div className="space-y-3 pt-2">
              <button type="button" onClick={handleLineLogin} className="w-full py-3.5 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition shadow-sm cursor-pointer">
                <MessageSquare className="w-4 h-4 fill-white" /> 使用 LINE 帳號一鍵授權登入
              </button>
              <button type="button" onClick={() => setShowLoginPrompt(false)} className="w-full py-2.5 text-[#8C7D70] hover:text-[#3E362E] text-xs md:text-sm transition cursor-pointer">先逛逛其他商品</button>
            </div>
          </div>
        </div>
      )}

      {/* 會員中心 Modal */}
      {memberModalOpen && lineUser && (
        <div className="fixed inset-0 bg-[#3E362E]/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0EAE1] pb-4">
              <div className="flex items-center gap-3.5">
                {lineUser.pictureUrl ? (
                  <img src={lineUser.pictureUrl} alt={lineUser.displayName} className="w-11 h-11 rounded-full border border-[#D5C7B8] object-cover" />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#F3ECE4] text-[#8C6239] flex items-center justify-center font-bold text-base">{lineUser.displayName[0]}</div>
                )}
                <div>
                  <h2 className="text-base md:text-lg font-bold text-[#3E362E]">{lineUser.displayName}</h2>
                  <p className="text-xs text-[#5A7D6C] font-medium flex items-center gap-1 mt-0.5"><ShieldCheck className="w-4 h-4" /> LINE 認證會員・會員中心</p>
                </div>
              </div>
              <button onClick={() => setMemberModalOpen(false)} className="text-[#8C7D70] hover:text-[#3E362E] p-1 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-[#FAF8F5] p-1.5 rounded-2xl border border-[#EAE3D9] text-xs font-bold">
              <button onClick={() => setMemberTab('profile')} className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1 ${memberTab === 'profile' ? 'bg-[#8C6239] text-white shadow-xs' : 'text-[#7A6B5D] hover:text-[#3E362E]'}`}>
                <MapPin className="w-3.5 h-3.5" /> 常用寄件
              </button>
              <button onClick={() => setMemberTab('coupons')} className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1 ${memberTab === 'coupons' ? 'bg-[#8C6239] text-white shadow-xs' : 'text-[#7A6B5D] hover:text-[#3E362E]'}`}>
                <Ticket className="w-3.5 h-3.5" /> 優惠券錢包
              </button>
              <button onClick={() => setMemberTab('contact')} className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1 ${memberTab === 'contact' ? 'bg-[#8C6239] text-white shadow-xs' : 'text-[#7A6B5D] hover:text-[#3E362E]'}`}>
                <MessageSquare className="w-3.5 h-3.5" /> 客服
              </button>
            </div>

            {memberTab === 'profile' ? (
              <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
                <div className="bg-[#FAF8F5] p-3.5 rounded-2xl border border-[#EAE3D9] text-[#5C4938] space-y-1">
                  <p className="font-bold text-[#8C6239] flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> 常用 7-11 寄件資料設定</p>
                  <p className="text-[11px] text-[#8C7D70]">在此預先設定您的真實姓名、電話與常備 7-11 門市，下次結帳將自動帶入！</p>
                </div>
                {profileSavedMsg && <div className="bg-[#EBF2EE] border border-[#C5D8CE] text-[#5A7D6C] p-3 rounded-xl font-bold">{profileSavedMsg}</div>}
                <div className="space-y-3">
                  <div>
                    <label className="text-[#5C4938] font-medium block mb-1">真實姓名 (領件核對證件) <span className="text-[#C86D51]">*必填</span></label>
                    <input type="text" required placeholder="例：林小魚" value={savedName} onChange={(e) => setSavedName(e.target.value)} className="w-full bg-[#FAF8F5] border border-[#DFD5C9] rounded-xl px-3.5 py-2.5 text-[#3E362E] focus:outline-none focus:border-[#8C6239]" />
                  </div>
                  <div>
                    <label className="text-[#5C4938] font-medium block mb-1">手機號碼 (10碼，09開頭) <span className="text-[#C86D51]">*必填</span></label>
                    <input type="tel" required maxLength={10} placeholder="例：0912345678" value={savedPhone} onChange={(e) => setSavedPhone(e.target.value)} className="w-full bg-[#FAF8F5] border border-[#DFD5C9] rounded-xl px-3.5 py-2.5 text-[#3E362E] font-mono focus:outline-none focus:border-[#8C6239]" />
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-[#5C4938] font-medium">常備 7-11 門市 <span className="text-[#C86D51]">*必填</span></label>
                      <button type="button" onClick={open711Map} className="text-[#8C6239] hover:underline flex items-center gap-1 font-bold cursor-pointer">🗺️ 地圖選門市 <ExternalLink className="w-3 h-3" /></button>
                    </div>
                    <input type="text" required readOnly onClick={open711Map} placeholder="點擊上方按鈕選擇 7-11 門市" value={savedStore} className="w-full bg-[#F5EFE8] border border-[#DFD5C9] rounded-xl px-3.5 py-2.5 text-[#5C4938] font-bold cursor-pointer" />
                  </div>
                </div>
                <button type="submit" className="w-full py-3 bg-[#8C6239] hover:bg-[#734F2C] text-white font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs">
                  <Save className="w-4 h-4" /> 儲存常用寄件資料
                </button>
              </form>
            ) : memberTab === 'coupons' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 bg-[#FAF8F5] p-1 rounded-xl border border-[#EAE3D9] text-xs">
                  <button
                    onClick={() => setCouponSubTab('claim')}
                    className={`py-2 rounded-lg font-bold transition cursor-pointer ${couponSubTab === 'claim' ? 'bg-[#8C6239] text-white shadow-xs' : 'text-[#7A6B5D] hover:text-[#3E362E]'}`}
                  >
                    🎁 領取優惠券 ({availableCoupons.filter(c => !myClaimedCoupons.some(mc => mc.id === c.id) && !allUserClaimedIds.includes(c.id)).length})
                  </button>
                  <button
                    onClick={() => setCouponSubTab('wallet')}
                    className={`py-2 rounded-lg font-bold transition cursor-pointer ${couponSubTab === 'wallet' ? 'bg-[#8C6239] text-white shadow-xs' : 'text-[#7A6B5D] hover:text-[#3E362E]'}`}
                  >
                    🎟️ 我的優惠券錢包 ({myClaimedCoupons.length})
                  </button>
                </div>

                {couponSubTab === 'claim' ? (
                  <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                    {availableCoupons.filter(c => !myClaimedCoupons.some(mc => mc.id === c.id) && !allUserClaimedIds.includes(c.id)).length === 0 ? (
                      <div className="text-center py-10 text-xs text-[#9E8E7E]">目前沒有可領取的優惠券（或您已全數領取並使用過）</div>
                    ) : (
                      availableCoupons
                        .filter(c => !myClaimedCoupons.some(mc => mc.id === c.id) && !allUserClaimedIds.includes(c.id))
                        .map((c) => (
                          <div key={c.id} className="bg-[#FAF8F5] border border-[#EAE3D9] rounded-2xl p-3.5 flex items-center justify-between text-xs">
                            <div className="space-y-1">
                              <span className="font-mono font-bold text-[#8C6239] bg-white px-2.5 py-1 rounded-lg border border-[#DFD2C3]">{c.code}</span>
                              <div className="text-[#3E362E] font-bold mt-1">折抵 NT$ {c.discount_amount}</div>
                              <div className="text-[11px] text-[#8C7D70]">滿 NT$ {c.min_spend} 可使用</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleClaimCoupon(c)}
                              className="px-4 py-2 rounded-xl font-bold transition text-xs cursor-pointer bg-[#8C6239] hover:bg-[#734F2C] text-white shadow-2xs"
                            >
                              立即領取
                            </button>
                          </div>
                        ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                    {myClaimedCoupons.length === 0 ? (
                      <div className="text-center py-10 text-xs text-[#9E8E7E]">您的錢包目前沒有優惠券，快去左側領取吧！</div>
                    ) : (
                      myClaimedCoupons.map((mc) => (
                        <div key={mc.id} className="bg-[#FAF8F5] border border-[#C5D8CE] rounded-2xl p-3.5 flex items-center justify-between text-xs">
                          <div className="space-y-1">
                            <span className="font-mono font-bold text-[#5A7D6C] bg-white px-2.5 py-1 rounded-lg border border-[#C5D8CE]">{mc.code}</span>
                            <div className="text-[#3E362E] font-bold mt-1">折抵 NT$ {mc.discount_amount}</div>
                            <div className="text-[11px] text-[#8C7D70]">滿 NT$ {mc.min_spend} 可使用</div>
                          </div>
                          <span className="px-3 py-1.5 bg-[#EBF2EE] text-[#5A7D6C] border border-[#C5D8CE] rounded-xl font-bold text-[11px]">
                            ✓ 可使用
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 text-center py-4">
                <div className="w-16 h-16 bg-[#06C755]/10 border border-[#06C755]/25 rounded-full flex items-center justify-center mx-auto text-[#06C755]">
                  <MessageSquare className="w-8 h-8 fill-[#06C755]" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-[#3E362E]">需要協助或修改訂單嗎？</h3>
                  <p className="text-xs text-[#7A6B5D] leading-relaxed max-w-xs mx-auto">若您有任何商品問題、需要更改 7-11 門市或查詢匯款進度，歡迎隨時透過 LINE 官方客服與我們聯繫！</p>
                </div>
                <a href="https://line.me/R/ti/p/@146vimco" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 w-full py-3.5 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold rounded-2xl text-sm transition shadow-sm cursor-pointer">
                  <MessageSquare className="w-4 h-4 fill-white" /> 點擊加入 LINE 官方客服
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 我的訂單 Modal */}
      {ordersModalOpen && lineUser && (
        <div className="fixed inset-0 bg-[#3E362E]/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0EAE1] pb-4">
              <div className="flex items-center gap-3">
                <Package className="w-6 h-6 text-[#8C6239]" />
                <h2 className="text-base md:text-lg font-bold text-[#3E362E]">我的訂單與採買進度</h2>
              </div>
              <button onClick={() => setOrdersModalOpen(false)} className="text-[#8C7D70] hover:text-[#3E362E] p-1 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#EAE3D9]">
              <button onClick={() => setBuyerOrderTab('active')} className={`py-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${buyerOrderTab === 'active' ? 'bg-[#8C6239] text-white shadow-2xs' : 'text-[#7A6B5D]'}`}>進行中 ({activeBuyerOrders.length})</button>
              <button onClick={() => setBuyerOrderTab('shipping')} className={`py-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${buyerOrderTab === 'shipping' ? 'bg-[#5A7D6C] text-white shadow-2xs' : 'text-[#7A6B5D]'}`}>準備出貨 ({shippingBuyerOrders.length})</button>
              <button onClick={() => setBuyerOrderTab('shipped')} className={`py-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${buyerOrderTab === 'shipped' ? 'bg-[#5B879E] text-white shadow-2xs' : 'text-[#7A6B5D]'}`}>已出貨 ({shippedBuyerOrders.length})</button>
              <button onClick={() => setBuyerOrderTab('completed')} className={`py-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${buyerOrderTab === 'completed' ? 'bg-[#3E362E] text-white shadow-2xs' : 'text-[#7A6B5D]'}`}>已完成 ({completedBuyerOrders.length})</button>
            </div>

            <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
              {displayedBuyerOrders.length === 0 ? (
                <div className="bg-[#FAF8F5] p-10 rounded-2xl text-center border border-[#EAE3D9] text-[#9E8E7E] text-xs">目前沒有此分類的訂單紀錄</div>
              ) : (
                displayedBuyerOrders.map((g, idx) => {
                  const currentShipping = g.shipping_fee
                  const appliedCoupon = appliedCoupons[g.uniqueKey]
                  const displayDiscount = appliedCoupon ? appliedCoupon.discount : g.discount_amount
                  const displayCouponCode = appliedCoupon ? appliedCoupon.code : g.coupon_code

                  return (
                    <div key={idx} className="bg-[#FAF8F5] border border-[#EAE3D9] rounded-2xl p-4 space-y-3 text-xs">
                      <div className="flex justify-between items-center border-b border-[#EAE3D9] pb-2">
                        <span className="bg-white border border-[#DFD2C3] text-[#8C6239] px-2.5 py-1 rounded-lg font-bold">{g.batch_name}</span>
                        <div className="text-right font-mono">
                          <span className="text-[11px] text-[#8C7D70]">
                            小計 NT$ {g.items_subtotal.toLocaleString()} + 運費 <span className="text-[#A67649] font-bold">{currentShipping === 0 ? '免運' : `NT$ ${currentShipping}`}</span>
                            {displayDiscount > 0 && <span className="text-[#C86D51]"> - 優惠({displayCouponCode}) NT$ {displayDiscount}</span>} = 
                          </span>
                          <span className="text-[#5A7D6C] font-bold text-sm ml-1">NT$ {g.total_amount.toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {g.items.map((it, iIdx) => {
                          const isBought = it.status === 'bought'
                          const isFailed = it.status === 'failed'
                          return (
                            <div key={iIdx} className="flex justify-between items-center text-[#3E362E]">
                              <div className="flex items-center gap-2">
                                <span className={`font-medium ${isFailed ? 'line-through text-[#A89B8E]' : ''}`}>• {it.name} {it.variant ? `(${it.variant})` : ''} × {it.quantity}</span>
                                {isBought && <span className="bg-[#EBF2EE] text-[#5A7D6C] border border-[#C5D8CE] text-[10px] px-2 py-0.5 rounded font-bold">✓ 買到</span>}
                                {isFailed && <span className="bg-[#FDF2EE] text-[#C86D51] border border-[#F1C5B8] text-[10px] px-2 py-0.5 rounded font-bold">✕ 缺貨</span>}
                                {!isBought && !isFailed && <span className="bg-[#F4ECE1] text-[#A67649] border border-[#E2D3C1] text-[10px] px-2 py-0.5 rounded font-bold">⏳ 搶單中</span>}
                              </div>
                              <span className={`font-mono ${isFailed ? 'line-through text-[#A89B8E]' : 'text-[#5A7D6C] font-bold'}`}>NT$ {it.price * it.quantity}</span>
                            </div>
                          )
                        })}
                      </div>

                      {g.overallState === 'ready_to_pay' && !appliedCoupon && myClaimedCoupons.length > 0 && (
                        <div className="pt-2 border-t border-[#EAE3D9] space-y-1">
                          <span className="text-[11px] text-[#7A6B5D] block font-medium">✨ 選擇您錢包中的優惠券：</span>
                          <div className="flex flex-wrap gap-1.5">
                            {myClaimedCoupons.map((mc) => (
                              <button
                                key={mc.id}
                                type="button"
                                onClick={() => handleSelectCouponToApply(g.uniqueKey, mc, g.items_subtotal)}
                                className="px-2.5 py-1 bg-white hover:bg-[#F5EFE8] border border-[#DFD2C3] text-[#8C6239] rounded-lg text-[11px] font-bold transition cursor-pointer"
                              >
                                🎟️ {mc.code} (折${mc.discount_amount})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {displayDiscount > 0 && (
                        <div className="bg-[#EBF2EE] border border-[#C5D8CE] text-[#5A7D6C] p-2.5 rounded-xl text-xs font-bold flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Ticket className="w-4 h-4 text-[#5A7D6C]" />
                            已使用優惠券：<strong>{displayCouponCode}</strong> (折抵 NT$ {displayDiscount})
                          </span>
                          {g.overallState === 'ready_to_pay' && appliedCoupon && (
                            <button onClick={() => setAppliedCoupons(prev => { const copy = {...prev}; delete copy[g.uniqueKey]; return copy; })} className="text-[#C86D51] hover:underline text-[11px]">移除</button>
                          )}
                        </div>
                      )}

                      {g.pay_status === 'reported' && (
                        <div className="bg-[#F4ECE1] border border-[#E2D3C1] text-[#A67649] p-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5">
                          <Clock className="w-4 h-4 animate-pulse" /> ⏳ 匯款資訊已送出，等待賣家查帳中...
                        </div>
                      )}

                      {g.overallState === 'ready_to_pay' && (
                        <div className="pt-2 border-t border-[#EAE3D9] flex justify-end">
                          <button
                            onClick={() => {
                              const coupon = appliedCoupons[g.uniqueKey]
                              setOrdersModalOpen(false)
                              setPayModalBatch({
                                batch_name: g.batch_name,
                                amount: g.total_amount,
                                orderIds: g.orderIds,
                                couponId: coupon?.id,
                                couponCode: coupon?.code,
                                discountAmount: coupon?.discount
                              })
                              setShippingName(savedName)
                              setShippingPhone(savedPhone)
                              setShippingStore(savedStore)
                            }}
                            className="px-4 py-2.5 bg-[#8C6239] hover:bg-[#734F2C] text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <CreditCard className="w-4 h-4" /> 匯款與填寫取件門市
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 結帳轉帳回報 Modal */}
      {payModalBatch && (
        <div className="fixed inset-0 bg-[#3E362E]/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0EAE1] pb-3">
              <h3 className="text-lg font-bold text-[#3E362E] flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#8C6239]" /> {payModalBatch.batch_name}・結帳轉帳
              </h3>
              <button onClick={() => setPayModalBatch(null)} className="text-[#8C7D70] hover:text-[#3E362E]"><X className="w-5 h-5" /></button>
            </div>

            <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#EAE3D9] text-sm space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[#7A6B5D]">本次應匯總額 (含運與折扣)</span>
                <span className="text-[#5A7D6C] font-mono font-bold text-xl">NT$ {payModalBatch.amount.toLocaleString()}</span>
              </div>
              {payModalBatch.couponCode && <div className="text-xs text-[#C86D51] font-medium">* 已使用優惠券「{payModalBatch.couponCode}」折抵 NT$ {payModalBatch.discountAmount}（送出後將自動自錢包移除）</div>}
              <div className="pt-2 border-t border-[#EAE3D9] text-xs text-[#5C4938] space-y-1.5">
                <p>🏦 銀行代碼：<span className="text-[#3E362E] font-mono font-bold">004 (臺灣銀行)</span></p>
                <p>💳 匯款帳號：<span className="text-[#3E362E] font-mono font-bold">0270-0869-3821</span></p>
                <p>👤 戶名：<span className="text-[#3E362E] font-bold">林O妤</span></p>
              </div>
            </div>

            <form onSubmit={handleReportPayment} className="space-y-4 text-sm">
              <div>
                <label className="text-[#5C4938] block mb-1.5 font-medium text-xs">匯款完成後，請輸入帳號末五碼（剛好 5 碼） <span className="text-[#C86D51]">*必填</span></label>
                <input type="text" required maxLength={5} placeholder="例：88990" value={bankLast5} onChange={(e) => setBankLast5(e.target.value)} className="w-full bg-[#FAF8F5] border border-[#DFD5C9] rounded-xl px-4 py-3 text-[#3E362E] font-mono text-center tracking-widest text-base focus:outline-none focus:border-[#8C6239]" />
              </div>

              <div className="pt-3 border-t border-[#F0EAE1] space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-[#8C6239] font-bold flex items-center gap-1"><MapPin className="w-4 h-4" /> 7-11 寄貨資料（0 元包裹純取貨）</span>
                  {savedName && (
                    <button type="button" onClick={() => { setShippingName(savedName); setShippingPhone(savedPhone); setShippingStore(savedStore); }} className="text-[11px] bg-[#EBF2EE] text-[#5A7D6C] border border-[#C5D8CE] px-2.5 py-1 rounded-lg font-bold hover:bg-[#DCE8E1] cursor-pointer">
                      ⚡ 一鍵代入常用資料
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-[#5C4938] block mb-1 text-xs">取件人真實姓名 (領件需核對證件) <span className="text-[#C86D51]">*必填</span></label>
                  <input type="text" required placeholder="例：林小魚" value={shippingName} onChange={(e) => setShippingName(e.target.value)} className="w-full bg-[#FAF8F5] border border-[#DFD5C9] rounded-xl px-3.5 py-2.5 text-[#3E362E] placeholder:text-[#B5A99C] focus:outline-none focus:border-[#8C6239] text-xs md:text-sm" />
                </div>

                <div>
                  <label className="text-[#5C4938] block mb-1 text-xs">取件人手機號碼 (10碼，09開頭) <span className="text-[#C86D51]">*必填</span></label>
                  <input type="tel" required maxLength={10} placeholder="例：0912345678" value={shippingPhone} onChange={(e) => setShippingPhone(e.target.value)} className="w-full bg-[#FAF8F5] border border-[#DFD5C9] rounded-xl px-3.5 py-2.5 text-[#3E362E] font-mono placeholder:text-[#B5A99C] focus:outline-none focus:border-[#8C6239] text-xs md:text-sm" />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#5C4938] text-xs">7-11 門市名稱與店號 <span className="text-[#C86D51]">*必填</span></label>
                    <button type="button" onClick={open711Map} className="text-xs text-[#8C6239] hover:underline flex items-center gap-1 font-bold cursor-pointer">
                      🗺️ 開啟 7-11 地圖選門市 <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input type="text" required readOnly onClick={open711Map} placeholder="請點擊右上角按鈕選擇 7-11 門市" value={shippingStore} className="w-full bg-[#F5EFE8] border border-[#DFD5C9] rounded-xl px-3.5 py-2.5 text-[#5C4938] font-bold placeholder:text-[#9E8E7E] focus:outline-none focus:border-[#8C6239] text-xs md:text-sm cursor-pointer select-none" />
                </div>
              </div>

              <button type="submit" disabled={reportingPay} className="w-full mt-3 py-3.5 bg-[#8C6239] hover:bg-[#734F2C] text-white font-bold rounded-xl text-xs md:text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer">
                <Send className="w-4 h-4" /> {reportingPay ? '送出中...' : '送出後五碼與寄貨資料，通知賣家查帳'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 已加入購物車提示窗 */}
      {addedItemModal && (
        <div className="fixed inset-0 bg-[#3E362E]/45 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 bg-[#EBF2EE] border border-[#C5D8CE] rounded-full flex items-center justify-center mx-auto text-[#5A7D6C]"><CheckCircle className="w-7 h-7" /></div>
            <div>
              <h3 className="text-lg font-bold text-[#3E362E]">已加入購物車！</h3>
              <p className="text-sm text-[#7A6B5D] mt-1">{addedItemModal.name}{addedItemModal.variant ? ` (${addedItemModal.variant})` : ''}</p>
              <p className="text-[#5A7D6C] font-mono font-bold mt-1 text-base">NT$ {addedItemModal.price.toLocaleString()}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button type="button" onClick={() => setAddedItemModal(null)} className="py-3 bg-[#F5EFE8] hover:bg-[#EAE1D6] text-[#5C4938] font-bold rounded-xl text-xs md:text-sm transition cursor-pointer">繼續搶其他款</button>
              <button type="button" onClick={() => { setAddedItemModal(null); setIsCartOpen(true); }} className="py-3 bg-[#8C6239] hover:bg-[#734F2C] text-white font-bold rounded-xl text-xs md:text-sm transition shadow-xs cursor-pointer">查看購物車 ({totalCount})</button>
            </div>
          </div>
        </div>
      )}

      {/* 購物車 Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 bg-[#3E362E]/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAE3D9] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0EAE1] pb-3">
              <h2 className="text-base md:text-lg font-bold text-[#3E362E] flex items-center gap-2"><ShoppingCart className="w-5 h-5 text-[#8C6239]" /> 購物車 ({totalCount})</h2>
              <button onClick={() => setIsCartOpen(false)} className="text-[#8C7D70] hover:text-[#3E362E] p-1 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            {cart.length === 0 ? (
              <p className="text-[#9E8E7E] text-sm text-center py-10">購物車目前是空的喔</p>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div key={item.id} className="flex justify-between items-center text-xs md:text-sm bg-[#FAF8F5] p-3.5 rounded-2xl border border-[#EAE3D9]">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs bg-white border border-[#DFD2C3] text-[#8C6239] px-2 py-0.5 rounded font-bold">{item.batch_name}</span>
                          <p className="font-bold text-[#3E362E]">{item.name}</p>
                        </div>
                        {item.selectedVariant && <span className="text-xs text-[#8C7D70] block">規格：{item.selectedVariant}</span>}
                        <p className="text-xs text-[#5A7D6C] font-bold font-mono">NT$ {item.price.toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button type="button" onClick={() => updateQuantity(item.id, -1)} className="w-7 h-7 bg-white border border-[#DFD5C9] rounded-xl hover:bg-[#F5EFE8] text-[#5C4938] flex items-center justify-center font-bold cursor-pointer text-sm">-</button>
                        <span className="w-5 text-center font-mono text-[#3E362E] font-bold">{item.quantity}</span>
                        <button type="button" onClick={() => updateQuantity(item.id, 1)} className="w-7 h-7 bg-white border border-[#DFD5C9] rounded-xl hover:bg-[#F5EFE8] text-[#5C4938] flex items-center justify-center font-bold cursor-pointer text-sm">+</button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-3 border-t border-[#F0EAE1] text-xs text-[#7A6B5D]">
                  <div className="flex justify-between">
                    <span>商品小計</span>
                    <span className="font-mono text-[#3E362E] font-medium">NT$ {itemsSubtotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>運費 <span className="text-[10px] text-[#9E8E7E]">(滿 NT$ {thresholdSetting} 免運)</span></span>
                    <span className="font-mono">{shippingFee === 0 ? <strong className="text-[#5A7D6C]">免運費</strong> : `NT$ ${shippingFee}`}</span>
                  </div>
                </div>

                <div className="pt-2 flex justify-between font-bold text-[#3E362E] text-base border-t border-[#F0EAE1]">
                  <span>預估總金額 (含運)</span>
                  <span className="text-[#5A7D6C] font-mono text-lg font-black">NT$ {totalPrice.toLocaleString()}</span>
                </div>

                <form onSubmit={handleSubmitOrder} className="space-y-3 pt-2 border-t border-[#F0EAE1]">
                  {lineUser && (
                    <div className="bg-[#FAF8F5] border border-[#EAE3D9] p-3.5 rounded-2xl flex items-center gap-3.5">
                      {lineUser.pictureUrl ? <img src={lineUser.pictureUrl} alt={lineUser.displayName} className="w-9 h-9 rounded-full object-cover border border-[#D5C7B8]" /> : <div className="w-9 h-9 rounded-full bg-[#F3ECE4] text-[#8C6239] flex items-center justify-center font-bold text-sm">{lineUser.displayName[0]}</div>}
                      <div className="text-xs md:text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#3E362E]">{lineUser.displayName}</span>
                          <span className="bg-[#EBF2EE] text-[#5A7D6C] border border-[#C5D8CE] text-xs px-2 py-0.5 rounded-full font-bold">LINE 已綁定</span>
                        </div>
                        <span className="text-[#8C7D70] block text-xs mt-0.5">溫層商品請分開獨立結帳</span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button type="button" onClick={() => setIsCartOpen(false)} className="w-full py-3.5 bg-[#F5EFE8] hover:bg-[#EAE1D6] text-[#5C4938] font-bold rounded-xl text-sm transition cursor-pointer">繼續選購</button>
                    <button type="submit" disabled={submitting || !lineUser} className="w-full py-3.5 bg-[#8C6239] hover:bg-[#734F2C] disabled:bg-[#E5DDD3] disabled:text-[#A89B8E] text-white font-bold rounded-xl text-sm transition shadow-sm cursor-pointer">
                      {submitting ? '登記中...' : '⚡️ 登記搶單'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function StoreFront() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] text-[#8C7D70] flex items-center justify-center text-sm">載入選物中...</div>}>
      <StoreContent />
    </Suspense>
  )
}