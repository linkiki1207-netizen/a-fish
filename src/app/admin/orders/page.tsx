'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  Package,
  Search,
  RefreshCw,
  Copy,
  CheckCircle,
  Truck,
  Clock,
  MapPin,
  Phone,
  User,
  RotateCcw,
  Archive,
  Printer,
  ClipboardCheck,
  AlertCircle,
  DollarSign
} from 'lucide-react'

interface OrderItem {
  id: string
  productId?: string
  batch_id?: string
  batch_name?: string
  name: string
  price: number
  cost?: number
  quantity: number
  selectedVariant?: string
  variant?: string
  status?: string
  type?: string
}

interface Order {
  id: string
  order_no: string
  batch_id?: string
  line_name: string
  buyer_name?: string
  buyer_phone?: string
  store_name?: string
  note?: string
  remit_last5?: string
  payment_last5?: string
  last_five?: string
  bank_last5?: string
  pay_last5?: string
  payment_account?: string
  total_amount: number
  status: string
  pay_status: string
  items: OrderItem[]
  created_at: string
}

interface Batch {
  id: string
  name: string
}

const extractLast5FromOrder = (ord: any): string => {
  const direct =
    ord?.remit_last5 ||
    ord?.payment_last5 ||
    ord?.last_five ||
    ord?.bank_last5 ||
    ord?.pay_last5 ||
    ord?.transfer_last5
  if (direct && String(direct).trim() !== '') {
    return String(direct).trim()
  }

  const note = String(ord?.note || '')
  const patterns = [
    /(?:已匯款)?(?:末\s*[5五]\s*碼|後\s*[5五]\s*碼|last\s*5)\s*[:：]?\s*([0-9]{3,5})/i,
    /(?:帳號|轉帳)\s*[:：]?\s*[0-9*_-]*?([0-9]{5})\b/i,
    /\b([0-9]{5})\b/
  ]

  for (const re of patterns) {
    const m = note.match(re)
    if (m?.[1]) return m[1]
  }
  return ''
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [productsMap, setProductsMap] = useState<Record<string, any>>({})
  const [selectedBatch, setSelectedBatch] = useState<string>('ALL')
  const [orderTab, setOrderTab] = useState<'active' | 'reported' | 'shipping' | 'shipped' | 'completed'>('active')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [copySuccessId, setCopySuccessId] = useState<string | null>(null)
  const [copyShipId, setCopyShipId] = useState<string | null>(null)

  const [shippingFeeSetting, setShippingFeeSetting] = useState(60)
  const [thresholdSetting, setThresholdSetting] = useState(2000)
  const [isFreeShippingAllSetting, setIsFreeShippingAllSetting] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [{ data: settingData }, { data: batchData }, { data: orderData, error }, { data: prodData }] =
        await Promise.all([
          supabase.from('site_settings').select('*').eq('id', 1).single(),
          supabase.from('batches').select('id, name').order('created_at', { ascending: false }),
          supabase.from('orders').select('*').order('created_at', { ascending: false }),
          supabase.from('products').select('*')
        ])

      if (settingData) {
        setShippingFeeSetting(Number(settingData.shipping_fee) || 60)
        setThresholdSetting(Number(settingData.free_shipping_threshold) || 2000)
        setIsFreeShippingAllSetting(Boolean(settingData.is_free_shipping_all))
      }

      if (batchData) setBatches(batchData)
      if (error) throw error

      const pMap: Record<string, any> = {}
      if (prodData) {
        prodData.forEach((p: any) => {
          pMap[p.id] = p
        })
        setProductsMap(pMap)
      }

      if (orderData) {
        const enrichedOrders = orderData.map((ord: any) => {
          if (ord.items && Array.isArray(ord.items)) {
            ord.items = ord.items.map((it: any) => ({
              ...it,
              cost: resolveItemUnitCost(it, pMap)
            }))
          }
          return ord
        })
        setOrders(enrichedOrders)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const resolveItemUnitCost = (item: any, pMap: Record<string, any>): number => {
    const prod =
      (item.productId && pMap[item.productId]) ||
      (item.id && pMap[item.id]) ||
      Object.values(pMap).find((p: any) => p.name === item.name)

    const targetVariant = item.selectedVariant || item.variant || ''

    if (prod && Array.isArray(prod.variants) && prod.variants.length > 0 && targetVariant) {
      const matched = prod.variants.find(
        (v: any) => typeof v === 'object' && v !== null && v.name === targetVariant
      )
      if (
        matched &&
        matched.cost !== undefined &&
        matched.cost !== null &&
        String(matched.cost) !== ''
      ) {
        return Number(matched.cost) || 0
      }
    }

    if (prod && prod.cost !== undefined && prod.cost !== null && String(prod.cost) !== '' && Number(prod.cost) > 0) {
      return Number(prod.cost) || 0
    }

    return Number(item.cost) || 0
  }

  const resolveBatchName = (ord: Order): string => {
    if (ord.batch_id) {
      const found = batches.find((b) => b.id === ord.batch_id)
      if (found) return found.name
    }
    if (ord.note) {
      const cleanNote = ord.note.split(' (')[0].trim()
      const found = batches.find((b) => b.name === cleanNote)
      if (found) return found.name
      if (cleanNote && !cleanNote.includes('折抵:')) return cleanNote
    }
    return '各國連線'
  }

  const getBatchBadgeWithFlag = (batchName: string) => {
    if (/[\u{1F1E6}-\u{1F1FF}]{2}/u.test(batchName)) return batchName
    if (batchName.includes('美國') || batchName.includes('美')) return `🇺🇸 ${batchName}`
    if (batchName.includes('韓國') || batchName.includes('韓')) return `🇰🇷 ${batchName}`
    if (batchName.includes('日本') || batchName.includes('日')) return `🇯🇵 ${batchName}`
    if (batchName.includes('香港') || batchName.includes('港')) return `🇭🇰 ${batchName}`
    if (batchName.includes('英國') || batchName.includes('英')) return `🇬🇧 ${batchName}`
    if (batchName.includes('泰國') || batchName.includes('泰')) return `🇹🇭 ${batchName}`
    if (batchName.includes('現貨')) return `🇹🇼 ${batchName}`
    return `🌍 ${batchName}`
  }

  const groupedOrders: Record<
    string,
    {
      key: string
      line_name: string
      buyer_name: string
      buyer_phone: string
      store_name: string
      batch_name: string
      batch_id?: string
      order_ids: string[]
      note: string
      payment_last5: string
      payment_account: string
      items: OrderItem[]
      items_subtotal: number
      shipping_fee: number
      discount_amount: number
      coupon_code: string
      total_amount: number
      total_profit: number
      latest_time: string
      status: string
      pay_status: string
    }
  > = {}

  orders.forEach((ord) => {
    const bName = resolveBatchName(ord)
    const groupKey = `${ord.line_name}_${ord.batch_id || bName}`

    let parsedCouponCode = ''
    let parsedDiscount = 0
    if (ord.pay_status !== 'unpaid' && ord.note && ord.note.includes('折抵:')) {
      try {
        const matchCode = ord.note.match(/優惠券:\s*([^,]+)/)
        const matchDisc = ord.note.match(/折抵:\s*([0-9]+)/)
        if (matchCode) parsedCouponCode = matchCode[1].trim()
        if (matchDisc) parsedDiscount = Number(matchDisc[1]) || 0
      } catch (e) {
        console.error(e)
      }
    }

    const ordLast5 = extractLast5FromOrder(ord)

    if (!groupedOrders[groupKey]) {
      groupedOrders[groupKey] = {
        key: groupKey,
        line_name: ord.line_name || '未登入買家',
        buyer_name: ord.buyer_name || '',
        buyer_phone: ord.buyer_phone || '',
        store_name: ord.store_name || '',
        batch_name: bName,
        batch_id: ord.batch_id,
        order_ids: [ord.id],
        note: ord.note || '',
        payment_last5: ordLast5,
        payment_account: ord.payment_account || '',
        items: [],
        items_subtotal: 0,
        shipping_fee: 0,
        discount_amount: parsedDiscount,
        coupon_code: parsedCouponCode,
        total_amount: 0,
        total_profit: 0,
        latest_time: ord.created_at,
        status: ord.status || 'pending_buy',
        pay_status: ord.pay_status || 'unpaid'
      }
    } else {
      if (!groupedOrders[groupKey].order_ids.includes(ord.id)) {
        groupedOrders[groupKey].order_ids.push(ord.id)
      }
      if (parsedDiscount > groupedOrders[groupKey].discount_amount) {
        groupedOrders[groupKey].discount_amount = parsedDiscount
        groupedOrders[groupKey].coupon_code = parsedCouponCode
      }
      if (!groupedOrders[groupKey].buyer_name && ord.buyer_name) {
        groupedOrders[groupKey].buyer_name = ord.buyer_name
      }
      if (!groupedOrders[groupKey].buyer_phone && ord.buyer_phone) {
        groupedOrders[groupKey].buyer_phone = ord.buyer_phone
      }
      if (!groupedOrders[groupKey].store_name && ord.store_name) {
        groupedOrders[groupKey].store_name = ord.store_name
      }
      if (!groupedOrders[groupKey].payment_last5 && ordLast5) {
        groupedOrders[groupKey].payment_last5 = ordLast5
      }
      if (!groupedOrders[groupKey].payment_account && ord.payment_account) {
        groupedOrders[groupKey].payment_account = ord.payment_account
      }
      if (ord.note && (!groupedOrders[groupKey].note || ord.note.length > groupedOrders[groupKey].note.length)) {
        groupedOrders[groupKey].note = ord.note
      }
    }

    if (ord.items && Array.isArray(ord.items)) {
      ord.items.forEach((item) => {
        const resolvedCost = resolveItemUnitCost(item, productsMap)
        groupedOrders[groupKey].items.push({ ...item, cost: resolvedCost })
        if (item.status !== 'failed') {
          const itemPrice = Number(item.price) || 0
          const itemCost = resolvedCost
          const itemQty = Number(item.quantity) || 1

          groupedOrders[groupKey].items_subtotal += itemPrice * itemQty
          groupedOrders[groupKey].total_profit += (itemPrice - itemCost) * itemQty
        }
      })
    }
  })

  Object.values(groupedOrders).forEach((g) => {
    let currentShipping = 0
    if (g.items_subtotal > 0) {
      if (!isFreeShippingAllSetting && g.items_subtotal < thresholdSetting) {
        currentShipping = shippingFeeSetting
      }
    }
    g.shipping_fee = currentShipping
    g.total_amount = Math.max(0, g.items_subtotal + currentShipping - g.discount_amount)
  })

  const groupList = Object.values(groupedOrders)

  const activeList = groupList.filter(
    (g) =>
      g.status !== 'completed' &&
      g.status !== 'shipped' &&
      g.status !== 'archived' &&
      g.pay_status !== 'reported' &&
      g.pay_status !== 'paid'
  )
  const reportedList = groupList.filter(
    (g) =>
      g.status !== 'completed' &&
      g.status !== 'shipped' &&
      g.status !== 'archived' &&
      g.pay_status === 'reported'
  )
  const shippingList = groupList.filter(
    (g) =>
      g.status !== 'completed' &&
      g.status !== 'shipped' &&
      g.status !== 'archived' &&
      g.pay_status === 'paid'
  )
  const shippedList = groupList.filter((g) => g.status === 'shipped')
  const completedList = groupList.filter((g) => g.status === 'completed')

  const getCurrentScopeList = () => {
    if (orderTab === 'active') return activeList
    if (orderTab === 'reported') return reportedList
    if (orderTab === 'shipping') return shippingList
    if (orderTab === 'shipped') return shippedList
    return completedList
  }

  const currentScopeList = getCurrentScopeList()

  const availableBatches = batches.filter((b) => {
    const count = currentScopeList.filter((g) => g.batch_name === b.name || g.batch_id === b.id).length
    return count > 0
  })

  const filteredList = currentScopeList.filter((g) => {
    const matchBatch = selectedBatch === 'ALL' || g.batch_name === selectedBatch
    const matchSearch =
      g.line_name.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      g.buyer_name.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      g.store_name.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      g.payment_last5.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      g.note.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      g.items.some((i) => i.name.toLowerCase().includes(searchKeyword.toLowerCase()))

    return matchBatch && matchSearch
  })

  const totalCalculatedRevenue = filteredList.reduce((sum, g) => sum + g.total_amount, 0)
  const totalCalculatedProfit = filteredList.reduce((sum, g) => sum + g.total_profit, 0)

  const handleArchiveOrder = async (orderIds: string[]) => {
    if (!confirm('確定要封存此訂單嗎？')) return
    const { error } = await supabase.from('orders').update({ status: 'archived' }).in('id', orderIds)
    if (!error) fetchData()
  }

  const handleRevertToActive = async (orderIds: string[]) => {
    if (!confirm('確定要將此訂單退回「進行中」嗎？')) return
    const { error } = await supabase.from('orders').update({ pay_status: 'unpaid' }).in('id', orderIds)
    if (!error) fetchData()
  }

  const copy711ShippingInfo = (g: (typeof groupList)[0]) => {
    const text = `【7-11 交貨便 0元純取貨】\n收件人：${g.buyer_name || g.line_name}\n手機：${
      g.buyer_phone || '未提供'
    }\n門市：${g.store_name || '未提供'}`
    navigator.clipboard.writeText(text)
    setCopyShipId(g.key)
    setTimeout(() => setCopyShipId(null), 2000)
  }

  const copyPaymentNotice = (g: (typeof groupList)[0]) => {
    const activeLines = g.items
      .filter((it) => it.status !== 'failed')
      .map((it) => {
        const variantLabel = it.selectedVariant || it.variant
        const variantText =
          variantLabel && variantLabel !== '單一規格' ? `（${variantLabel}）` : ''
        const qty = Number(it.quantity) || 1
        const price = Number(it.price) || 0
        return `- ${it.name}${variantText} × ${qty}｜NT$ ${(price * qty).toLocaleString()}`
      })

    const failedLines = g.items
      .filter((it) => it.status === 'failed')
      .map((it) => {
        const variantLabel = it.selectedVariant || it.variant
        const variantText =
          variantLabel && variantLabel !== '單一規格' ? `（${variantLabel}）` : ''
        const qty = Number(it.quantity) || 1
        return `- ${it.name}${variantText} × ${qty}（缺貨未計入）`
      })

    const sections = [
      `【一條魚選物所｜訂單與匯款通知】🐟`,
      `嗨 ${g.line_name}～`,
      `您跟團的「${g.batch_name}」採買統計完成囉！`,
      ``,
      `📝 已購得商品明細：`,
      ...(activeLines.length > 0 ? activeLines : ['- （無成功購得品項）']),
      ...(failedLines.length > 0 ? ['', '⚠️ 缺貨未買到品項：', ...failedLines] : []),
      ``,
      `💰 金額明細：`,
      `- 商品小計：NT$ ${g.items_subtotal.toLocaleString()}`,
      `- 7-11 運費：${g.shipping_fee === 0 ? 'NT$ 0（已達免運）' : `NT$ ${g.shipping_fee}`}`,
      ...(g.discount_amount > 0 ? [`- 優惠折抵 (${g.coupon_code})：-NT$ ${g.discount_amount}`] : []),
      `- 應匯款總金額：NT$ ${g.total_amount.toLocaleString()}`,
      ``,
      `👉 下一步請至『會員中心』儲存常用寄件資料，即可一鍵代入常用資料！`,
      `接著至『查看我的訂單』→ 點擊『匯款與填寫取件門市』，完成匯款並回報後五碼與取貨門市`,
      `https://a-fish.vercel.app/go`
    ]

    navigator.clipboard.writeText(sections.join('\n'))
    setCopySuccessId(g.key)
    setTimeout(() => setCopySuccessId(null), 2000)
  }

  const printShippingLabel = (g: (typeof groupList)[0]) => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) return alert('請允許瀏覽器彈出視窗')

    const itemsHtml = g.items
      .filter((i) => i.status !== 'failed')
      .map((i) => {
        const itemQty = Number(i.quantity) || 1
        const itemPrice = Number(i.price) || 0
        const vLabel = i.selectedVariant || i.variant
        return `<li>${i.name} ${vLabel && vLabel !== '單一規格' ? `(${vLabel})` : ''} × ${itemQty} ＝ NT$ ${(
          itemPrice * itemQty
        ).toLocaleString()}</li>`
      })
      .join('')

    printWindow.document.write(`
      <html>
        <head>
          <title>一条魚代購｜出貨單 - ${g.buyer_name || g.line_name}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: sans-serif; padding: 0; color: #111; line-height: 1.6; font-size: 14px; }
            h2 { text-align: center; margin-bottom: 4px; font-size: 22px; font-weight: 900; }
            .subtitle { text-align: center; font-size: 13px; color: #555; margin-bottom: 24px; }
            .section { margin-bottom: 18px; border-bottom: 1px dashed #ccc; padding-bottom: 14px; }
            .row { display: flex; justify-content: space-between; margin-bottom: 6px; }
            ul { padding-left: 20px; margin: 8px 0; }
            li { margin-bottom: 6px; }
            .total-box { font-size: 17px; font-weight: bold; text-align: right; margin-top: 12px; }
            .notes { font-size: 12px; color: #441; background: #fffdf0; border: 1px solid #e2d96d; padding: 12px; border-radius: 6px; margin-top: 24px; }
            .notes ol { padding-left: 16px; margin: 4px 0; }
          </style>
        </head>
        <body>
          <h2>🛍️ 一条魚代購｜出貨單</h2>
          <div class="subtitle">專案：${g.batch_name}</div>

          <div class="section">
            <p><strong>收件人：</strong>${g.buyer_name || g.line_name} (${g.buyer_phone || '未提供'})</p>
            <p><strong>寄件門市：</strong>${g.store_name || '未提供'}</p>
          </div>

          <div class="section">
            <p><strong>📦 商品明細：</strong></p>
            <ul>${itemsHtml}</ul>
          </div>

          <div class="section">
            <div class="row"><span>商品小計：</span><span>NT$ ${g.items_subtotal.toLocaleString()}</span></div>
            <div class="row"><span>運費：</span><span>${g.shipping_fee === 0 ? '免運費' : `NT$ ${g.shipping_fee}`}</span></div>
            ${
              g.discount_amount > 0
                ? `<div class="row" style="color: #d9534f;"><span>優惠券折抵 (${g.coupon_code})：</span><span>-NT$ ${g.discount_amount}</span></div>`
                : ''
            }
            <div class="total-box">應收總額：NT$ ${g.total_amount.toLocaleString()}</div>
          </div>

          <div class="notes">
            <strong>💡 溫馨提醒與注意事項：</strong>
            <ol>
              <li>收到包裹後請務必開箱錄影，以保障雙方權益。</li>
              <li>若商品有任何問題，請透過 LINE 官方客服與我們聯繫，我們會盡快為您處理。</li>
              <li>感謝您的支持與信任，期待下次再為您服務！</li>
            </ol>
          </div>

          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  const handleConfirmPaid = async (orderIds: string[]) => {
    const { error } = await supabase.from('orders').update({ pay_status: 'paid' }).in('id', orderIds)
    if (!error) {
      const targetGroup = groupList.find((g) => g.order_ids.some((id) => orderIds.includes(id)))
      if (targetGroup) {
        try {
          await fetch('/api/line/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'payment_confirmed',
              lineName: targetGroup.line_name,
              batchName: targetGroup.batch_name,
              amount: targetGroup.total_amount
            })
          })
        } catch (err) {
          console.error('入帳 LINE 通知發送失敗:', err)
        }
      }
      fetchData()
    }
  }

  const handleRevertPayment = async (orderIds: string[]) => {
    if (!confirm('確定移回待入帳？')) return
    const { error } = await supabase.from('orders').update({ pay_status: 'reported' }).in('id', orderIds)
    if (!error) fetchData()
  }

  const handleMarkAsShipped = async (orderIds: string[]) => {
    const { error } = await supabase
      .from('orders')
      .update({ status: 'shipped', pay_status: 'paid' })
      .in('id', orderIds)
    if (!error) {
      const targetGroup = groupList.find((g) => g.order_ids.some((id) => orderIds.includes(id)))
      if (targetGroup) {
        try {
          await fetch('/api/line/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'order_shipped',
              lineName: targetGroup.line_name,
              batchName: targetGroup.batch_name,
              storeName: targetGroup.store_name
            })
          })
        } catch (err) {
          console.error('出貨 LINE 通知發送失敗:', err)
        }
      }
      fetchData()
    }
  }

  const handleMarkAsCompleted = async (orderIds: string[]) => {
    const { error } = await supabase
      .from('orders')
      .update({ status: 'completed', pay_status: 'paid' })
      .in('id', orderIds)
    if (!error) fetchData()
  }

  const handleRevertToShipping = async (orderIds: string[]) => {
    if (!confirm('確定移回準備出貨？')) return
    const { error } = await supabase.from('orders').update({ status: 'bought' }).in('id', orderIds)
    if (!error) fetchData()
  }

  const handleRevertToShipped = async (orderIds: string[]) => {
    if (!confirm('確定移回已出貨？')) return
    const { error } = await supabase.from('orders').update({ status: 'shipped' }).in('id', orderIds)
    if (!error) fetchData()
  }

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
            <Package className="w-6 h-6 text-emerald-400" />
            買家整單與結帳中樞 (7-11 交貨便)
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            出貨寄出後訂單將自動歸檔，運費規則已同步套用全站設定（滿 NT$ {thresholdSetting} 免運，運費 NT$ {shippingFeeSetting}）。
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="bg-slate-900 border border-slate-800 px-5 py-2.5 rounded-2xl flex items-center gap-4">
            <div>
              <span className="text-xs text-slate-400 block">
                {orderTab === 'completed' ? '已完成訂單總額' : '分頁應收總額'}
              </span>
              <span className="text-white font-mono font-bold text-base">
                NT$ {totalCalculatedRevenue.toLocaleString()}
              </span>
            </div>
            <div className="pl-4 border-l border-slate-800">
              <span className="text-xs text-emerald-400 block font-bold flex items-center gap-0.5">
                <DollarSign className="w-3.5 h-3.5" /> 實估淨賺 (毛利)
              </span>
              <span className="text-emerald-400 font-mono font-black text-lg">
                NT$ {totalCalculatedProfit.toLocaleString()}
              </span>
            </div>
          </div>

          <button
            onClick={fetchData}
            className="p-3 bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-xl border border-slate-800 transition flex items-center gap-2 text-sm font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> 重新整理
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl">
        <button
          onClick={() => {
            setOrderTab('active')
            setSelectedBatch('ALL')
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
            orderTab === 'active'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Clock className="w-3.5 h-3.5" /> 進行中 ({activeList.length})
        </button>
        <button
          onClick={() => {
            setOrderTab('reported')
            setSelectedBatch('ALL')
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
            orderTab === 'reported'
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5" /> 待入帳 ({reportedList.length})
        </button>
        <button
          onClick={() => {
            setOrderTab('shipping')
            setSelectedBatch('ALL')
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
            orderTab === 'shipping'
              ? 'bg-blue-600 text-white shadow-md'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Truck className="w-3.5 h-3.5" /> 準備出貨 ({shippingList.length})
        </button>
        <button
          onClick={() => {
            setOrderTab('shipped')
            setSelectedBatch('ALL')
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
            orderTab === 'shipped'
              ? 'bg-purple-600 text-white shadow-md'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Package className="w-3.5 h-3.5" /> 已出貨 ({shippedList.length})
        </button>
        <button
          onClick={() => {
            setOrderTab('completed')
            setSelectedBatch('ALL')
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
            orderTab === 'completed'
              ? 'bg-slate-800 text-slate-100 shadow-md border border-slate-700'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Archive className="w-3.5 h-3.5" /> 已完成訂單 ({completedList.length})
        </button>
      </div>

      {availableBatches.length > 0 && (
        <div className="flex gap-2.5 pb-1 overflow-x-auto">
          <button
            onClick={() => setSelectedBatch('ALL')}
            className={`px-4.5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition cursor-pointer ${
              selectedBatch === 'ALL'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
            }`}
          >
            全部 ({currentScopeList.length})
          </button>
          {availableBatches.map((b) => {
            const count = currentScopeList.filter((g) => g.batch_name === b.name || g.batch_id === b.id).length
            return (
              <button
                key={b.id}
                onClick={() => setSelectedBatch(b.name)}
                className={`px-4.5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-2 ${
                  selectedBatch === b.name
                    ? 'bg-emerald-500 text-slate-950 shadow-md'
                    : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                {getBatchBadgeWithFlag(b.name)} ({count})
              </button>
            )
          })}
        </div>
      )}

      <div className="relative">
        <Search className="w-5 h-5 text-slate-400 absolute left-4 top-4" />
        <input
          type="text"
          placeholder="搜尋買家 LINE 暱稱、真實姓名、手機、末五碼或 7-11 門市..."
          value={searchKeyword}
          onChange={(e) => setSearchKeyword(e.target.value)}
          className="w-full bg-slate-900 border border-slate-800 rounded-2xl pl-12 pr-4 py-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
        />
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate-400 text-sm">載入整單資料中...</div>
      ) : filteredList.length === 0 ? (
        <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl p-16 text-center text-slate-400 text-sm">
          目前此分頁沒有任何訂單
        </div>
      ) : (
        <div className="space-y-5">
          {filteredList.map((g) => {
            const isCompleted = g.status === 'completed'

            return (
              <div
                key={g.key}
                className={`bg-slate-900 border rounded-3xl p-6 space-y-4 shadow-xl transition ${
                  isCompleted
                    ? 'border-slate-800/50 bg-slate-950/60 opacity-80'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-800/80 pb-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-lg font-black text-white">{g.line_name}</span>
                      <span className="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg font-bold">
                        {getBatchBadgeWithFlag(g.batch_name)}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        {new Date(g.latest_time).toLocaleString('zh-TW')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        {g.buyer_name || '待結帳確認'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        {g.buyer_phone || '待結帳確認'}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        {g.store_name || '待結帳確認'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                        核對末五碼：{g.payment_last5 || '未填寫'}
                      </span>
                      {g.payment_account && (
                        <span className="text-slate-400">帳號：{g.payment_account}</span>
                      )}
                      <span className="text-slate-400 break-all">
                        raw note: {g.note || '(空)'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-between lg:justify-end">
                    <div className="flex flex-wrap items-center gap-2">
                      {orderTab === 'active' && (
                        <>
                          <button
                            onClick={() => copyPaymentNotice(g)}
                            className="px-3.5 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                          >
                            {copySuccessId === g.key ? (
                              <>
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> 已複製
                              </>
                            ) : (
                              <>
                                <MessageSquareIcon className="w-3.5 h-3.5" /> 複製匯款通知
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleConfirmPaid(g.order_ids)}
                            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                          >
                            <CheckCircle className="w-3.5 h-3.5" /> 確認已收款
                          </button>
                        </>
                      )}

                      {orderTab === 'reported' && (
                        <>
                          <button
                            onClick={() => handleRevertToActive(g.order_ids)}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> 退回進行中
                          </button>
                          <button
                            onClick={() => handleConfirmPaid(g.order_ids)}
                            className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" /> 核對入帳（移至準備出貨）
                          </button>
                        </>
                      )}

                      {orderTab === 'shipping' && (
                        <>
                          <button
                            onClick={() => copy711ShippingInfo(g)}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            {copyShipId === g.key ? (
                              <>
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> 已複製
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> 複製寄件
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => printShippingLabel(g)}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <Printer className="w-3.5 h-3.5" /> 列印出貨單
                          </button>
                          <button
                            onClick={() => handleRevertPayment(g.order_ids)}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> 移回待入帳
                          </button>
                          <button
                            onClick={() => handleMarkAsShipped(g.order_ids)}
                            className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                          >
                            <Truck className="w-3.5 h-3.5" /> 標記已出貨
                          </button>
                        </>
                      )}

                      {orderTab === 'shipped' && (
                        <>
                          <button
                            onClick={() => handleRevertToShipping(g.order_ids)}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> 移回準備出貨
                          </button>
                          <button
                            onClick={() => handleMarkAsCompleted(g.order_ids)}
                            className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition"
                          >
                            <Archive className="w-3.5 h-3.5" /> 完成訂單
                          </button>
                        </>
                      )}

                      {orderTab === 'completed' && (
                        <>
                          <button
                            onClick={() => handleRevertToShipped(g.order_ids)}
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> 移回已出貨
                          </button>
                          <button
                            onClick={() => handleArchiveOrder(g.order_ids)}
                            className="px-3 py-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            封存隱藏
                          </button>
                        </>
                      )}
                    </div>

                    <div className="text-right font-mono pl-2">
                      <div className="text-[11px] text-slate-400">
                        小計 NT$ {g.items_subtotal.toLocaleString()} + 運費 NT$ {g.shipping_fee}
                        {g.discount_amount > 0 ? ` - 折抵 NT$ ${g.discount_amount}` : ''}
                      </div>
                      <div className="text-base font-black text-white">
                        應收：NT$ {g.total_amount.toLocaleString()}
                      </div>
                      <div className="text-xs font-bold text-emerald-400">
                        淨賺：NT$ {g.total_profit.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-emerald-400" /> 本單商品明細：
                  </div>
                  <div className="divide-y divide-slate-900">
                    {g.items.map((it, idx) => {
                      const isFailed = it.status === 'failed'
                      const qty = Number(it.quantity) || 1
                      const price = Number(it.price) || 0
                      const cost = Number(it.cost) || 0
                      const lineTotal = price * qty
                      const lineCost = cost * qty
                      const lineProfit = lineTotal - lineCost
                      const vLabel = it.selectedVariant || it.variant

                      return (
                        <div
                          key={idx}
                          className={`py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                            isFailed ? 'line-through text-slate-500' : 'text-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{it.name}</span>
                            <span className="text-slate-400 font-mono">× {qty}</span>
                            {vLabel && vLabel !== '單一規格' && (
                              <span className="text-[11px] bg-slate-900 text-slate-300 border border-slate-800 px-2 py-0.5 rounded">
                                規格：{vLabel}
                              </span>
                            )}
                            {isFailed && (
                              <span className="text-[10px] text-rose-400 no-underline">（缺貨）</span>
                            )}
                          </div>

                          <div className="font-mono text-xs flex flex-wrap items-center gap-3">
                            <span>售價 NT$ {lineTotal.toLocaleString()}</span>
                            <span className="text-amber-300">
                              (成本 NT$ {lineCost.toLocaleString()})
                            </span>
                            <span className="text-emerald-400 font-bold">
                              淨賺 NT$ {lineProfit.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function MessageSquareIcon(props: React.SVGProps<SVGSVGElement>) {
  return <Copy {...props} />
}