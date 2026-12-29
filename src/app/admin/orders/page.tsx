'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { ShoppingBag, Search, RefreshCw, Copy, Check, Package } from 'lucide-react'

interface OrderItem {
  id: string
  order_no?: string
  batch_id?: string | null
  line_name?: string
  buyer_name?: string
  customer_name?: string
  phone?: string
  store_name?: string
  store_code?: string
  note?: string | null
  status?: string
  pay_status?: string
  total_amount?: number
  total_price?: number
  items?: any[]
  created_at: string
}

interface BatchItem {
  id: string
  name: string
}

type StatusFilter = 'ALL' | 'active' | 'pending_pay' | 'preparing' | 'shipped' | 'completed' | 'cancelled'

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: '全部' },
  { key: 'active', label: '進行中' },
  { key: 'pending_pay', label: '待入帳' },
  { key: 'preparing', label: '準備出貨' },
  { key: 'shipped', label: '已出貨' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' }
]

const STATUS_LABELS: Record<string, string> = {
  pending: '進行中',
  active: '進行中',
  pending_pay: '待入帳',
  preparing: '準備出貨',
  shipped: '已出貨',
  completed: '已完成',
  cancelled: '已取消'
}

const normalizeOrderStatus = (ord: OrderItem): StatusFilter => {
  const raw = (ord.status || '').toLowerCase()
  if (raw === 'cancelled') return 'cancelled'
  if (raw === 'completed' || raw === 'done' || raw === 'archived') return 'completed'
  if (raw === 'shipped') return 'shipped'
  if (raw === 'preparing' || raw === 'ready_to_ship') return 'preparing'
  if (raw === 'pending_pay' || raw === 'awaiting_payment') return 'pending_pay'
  return 'active'
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderItem[]>([])
  const [batches, setBatches] = useState<BatchItem[]>([])
  const [productsMap, setProductsMap] = useState<Record<string, any>>({})
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [shippingFee, setShippingFee] = useState(60)
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(2000)
  const [freeShippingAll, setFreeShippingAll] = useState(false)
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchOrdersAndProducts()
  }, [])

  const fetchOrdersAndProducts = async () => {
    setLoading(true)
    try {
      const [{ data: ordData }, { data: batchData }, { data: prodData }, { data: settingsData }] =
        await Promise.all([
          supabase.from('orders').select('*').order('created_at', { ascending: false }),
          supabase.from('batches').select('id, name').order('created_at', { ascending: false }),
          supabase.from('products').select('*'),
          supabase.from('site_settings').select('*').limit(1).single()
        ])

      if (ordData) setOrders(ordData)
      if (batchData) setBatches(batchData)

      if (prodData) {
        const map: Record<string, any> = {}
        prodData.forEach((p: any) => {
          map[p.id] = p
        })
        setProductsMap(map)
      }

      if (settingsData) {
        setShippingFee(Number(settingsData.shipping_fee) || 60)
        setFreeShippingThreshold(Number(settingsData.free_shipping_threshold) || 2000)
        setFreeShippingAll(Boolean(settingsData.is_free_shipping_all))
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: string) => {
    setUpdatingId(orderId)
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: nextStatus })
        .eq('id', orderId)

      if (error) throw error
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o)))
    } catch (err: any) {
      console.error(err)
      alert(`更新訂單狀態失敗：${err?.message || '未知錯誤'}`)
    } finally {
      setUpdatingId(null)
    }
  }

  const handleUpdatePayStatus = async (orderId: string, nextPayStatus: string) => {
    setUpdatingId(orderId)
    try {
      const { error } = await supabase
        .from('orders')
        .update({ pay_status: nextPayStatus })
        .eq('id', orderId)

      if (error) throw error
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, pay_status: nextPayStatus } : o))
      )
    } catch (err: any) {
      console.error(err)
      alert(`更新付款狀態失敗：${err?.message || '未知錯誤'}`)
    } finally {
      setUpdatingId(null)
    }
  }

  const getItemUnitCost = (item: any): number => {
    const prod =
      (item.productId && productsMap[item.productId]) ||
      (item.id && productsMap[item.id]) ||
      Object.values(productsMap).find((p: any) => p.name === item.name)

    const variantName = item.selectedVariant || item.variant || ''

    if (prod && Array.isArray(prod.variants) && prod.variants.length > 0 && variantName) {
      const matched = prod.variants.find(
        (v: any) => typeof v === 'object' && v !== null && v.name === variantName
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

    if (prod && prod.cost !== undefined && prod.cost !== null && String(prod.cost) !== '') {
      return Number(prod.cost) || 0
    }

    return Number(item.cost) || 0
  }

  const parseCouponDiscount = (note?: string | null): number => {
    if (!note || !note.includes('折抵:')) return 0
    const match = note.match(/折抵:\s*([0-9]+)/)
    return match ? Number(match[1]) || 0 : 0
  }

  const batchAndSearchOrders = orders.filter((ord) => {
    if (selectedBatchId !== 'ALL' && ord.batch_id !== selectedBatchId) return false
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase()
      const buyer = `${ord.line_name || ''} ${ord.buyer_name || ''} ${ord.customer_name || ''} ${
        ord.phone || ''
      } ${ord.store_name || ''} ${ord.order_no || ''}`.toLowerCase()
      if (!buyer.includes(q)) return false
    }
    return true
  })

  const filteredOrders = batchAndSearchOrders.filter((ord) => {
    if (statusFilter === 'ALL') return true
    return normalizeOrderStatus(ord) === statusFilter
  })

  const enrichedOrders = filteredOrders.map((ord) => {
    const rawItems = Array.isArray(ord.items) ? ord.items : []
    const activeItems = rawItems.filter((it: any) => it.status !== 'failed')

    const detailedItems = rawItems.map((it: any) => {
      const qty = Number(it.quantity) || 1
      const unitPrice = Number(it.price) || 0
      const unitCost = getItemUnitCost(it)
      const isFailed = it.status === 'failed'
      const lineTotal = unitPrice * qty
      const lineCost = unitCost * qty
      const lineProfit = lineTotal - lineCost
      return {
        name: it.name || '未命名商品',
        variant: it.selectedVariant || it.variant || '',
        qty,
        unitPrice,
        unitCost,
        lineTotal,
        lineCost,
        lineProfit,
        isFailed
      }
    })

    const subtotal = activeItems.reduce(
      (sum: number, it: any) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
      0
    )

    const orderCost = activeItems.reduce(
      (sum: number, it: any) => sum + getItemUnitCost(it) * (Number(it.quantity) || 1),
      0
    )

    const chargedShipping =
      subtotal === 0 || freeShippingAll || subtotal >= freeShippingThreshold ? 0 : shippingFee

    const absorbedShipping =
      subtotal > 0 && subtotal < freeShippingThreshold && chargedShipping === 0 ? shippingFee : 0

    const couponDiscount = parseCouponDiscount(ord.note)

    const receivable =
      ord.status === 'cancelled'
        ? 0
        : Math.max(0, subtotal + chargedShipping - couponDiscount)

    const orderNetProfit =
      ord.status === 'cancelled' ? 0 : subtotal - orderCost - couponDiscount - absorbedShipping

    const batchName =
      batches.find((b) => b.id === ord.batch_id)?.name ||
      ord.note?.split(' (')[0] ||
      '未指定批次'

    const normalizedStatus = normalizeOrderStatus(ord)

    return {
      ...ord,
      batchName,
      normalizedStatus,
      detailedItems,
      subtotal,
      chargedShipping,
      couponDiscount,
      orderCost,
      receivable,
      orderNetProfit
    }
  })

  const totalReceivable = enrichedOrders.reduce((s, o) => s + o.receivable, 0)
  const totalNetProfit = enrichedOrders.reduce((s, o) => s + o.orderNetProfit, 0)

  const handleCopyNotice = (o: (typeof enrichedOrders)[number]) => {
    const buyer = o.line_name || o.buyer_name || o.customer_name || '買家'

    const activeLines = o.detailedItems
      .filter((it) => !it.isFailed)
      .map((it) => {
        const variantText =
          it.variant && it.variant !== '單一規格' ? `（${it.variant}）` : ''
        return `- ${it.name}${variantText} × ${it.qty}｜NT$ ${it.lineTotal.toLocaleString()}`
      })

    const failedLines = o.detailedItems
      .filter((it) => it.isFailed)
      .map((it) => {
        const variantText =
          it.variant && it.variant !== '單一規格' ? `（${it.variant}）` : ''
        return `- ${it.name}${variantText} × ${it.qty}（缺貨未計入）`
      })

    const finalTotal = Math.max(0, o.subtotal + o.chargedShipping - o.couponDiscount)

    const sections = [
      `【一條魚選物所｜訂單與匯款通知】🐟`,
      `嗨 ${buyer}～`,
      `您跟團的「${o.batchName}」採買統計完成囉！`,
      ``,
      `📝 已購得商品明細：`,
      ...(activeLines.length > 0 ? activeLines : ['- （無成功購得品項）']),
      ...(failedLines.length > 0 ? ['', '⚠️ 缺貨未買到品項：', ...failedLines] : []),
      ``,
      `💰 金額明細：`,
      `- 商品小計：NT$ ${o.subtotal.toLocaleString()}`,
      `- 7-11 運費：NT$ ${o.chargedShipping.toLocaleString()}${
        o.chargedShipping === 0 ? '（已達免運）' : ''
      }`,
      ...(o.couponDiscount > 0 ? [`- 優惠折抵：-NT$ ${o.couponDiscount.toLocaleString()}`] : []),
      `- 應匯款總金額：NT$ ${finalTotal.toLocaleString()}`,
      ``,
      `👉 下一步請至『會員中心』儲存常用寄件資料，即可一鍵代入常用資料！`,
      `接著至『查看我的訂單』→ 點擊『匯款與填寫取件門市』，完成匯款並回報後五碼與取貨門市`,
      `https://a-fish.vercel.app/go`
    ]

    navigator.clipboard.writeText(sections.join('\n'))
    setCopiedOrderId(o.id)
    setTimeout(() => setCopiedOrderId(null), 2000)
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            買家整單與結帳中樞 (7-11 交貨便)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            出貨寄出後訂單將自動歸檔，運費規則已同步套用全站設定（滿 NT$ {freeShippingThreshold.toLocaleString()} 免運，運費 NT$ {shippingFee}）。
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-2 text-right font-mono">
            <div className="text-[10px] text-slate-400">分頁應收總額</div>
            <div className="text-sm font-black text-white">NT$ {totalReceivable.toLocaleString()}</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-2 text-right font-mono">
            <div className="text-[10px] text-emerald-400">實估淨賺 (毛利)</div>
            <div className="text-sm font-black text-emerald-400">
              NT$ {totalNetProfit.toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            onClick={fetchOrdersAndProducts}
            className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-400" /> 重新整理
          </button>
        </div>
      </div>

      {/* 訂單狀態分頁列 */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const count =
            tab.key === 'ALL'
              ? batchAndSearchOrders.length
              : batchAndSearchOrders.filter((o) => normalizeOrderStatus(o) === tab.key).length
          const isActive = statusFilter === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                isActive
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {tab.label} ({count})
            </button>
          )
        })}
      </div>

      {/* 批次篩選與搜尋 */}
      <div className="flex flex-col sm:flex-row gap-3">
        <select
          value={selectedBatchId}
          onChange={(e) => setSelectedBatchId(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 font-bold cursor-pointer"
        >
          <option value="ALL">全部批次 ({orders.length})</option>
          {batches.map((b) => {
            const c = orders.filter((o) => o.batch_id === b.id).length
            return (
              <option key={b.id} value={b.id}>
                {b.name} ({c})
              </option>
            )
          })}
        </select>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="搜尋買家 LINE 暱稱、真實姓名、手機或 7-11 門市..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-xs text-slate-500">載入訂單中...</div>
      ) : enrichedOrders.length === 0 ? (
        <div className="text-center py-16 text-xs text-slate-500">目前沒有符合條件的訂單</div>
      ) : (
        <div className="space-y-4">
          {enrichedOrders.map((o) => {
            const buyer = o.line_name || o.buyer_name || o.customer_name || '未具名買家'
            const currentStatusValue =
              o.status && STATUS_LABELS[o.status] ? o.status : o.normalizedStatus
            return (
              <div
                key={o.id}
                className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-white">{buyer}</span>
                      <span className="text-[11px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg font-bold">
                        {o.batchName}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {new Date(o.created_at).toLocaleString('zh-TW')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      {o.phone ? `手機：${o.phone} ｜ ` : ''}
                      {o.store_name ? `門市：${o.store_name}` : '尚未填寫取貨門市'}
                      {o.order_no ? ` ｜ 單號：${o.order_no}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      aria-label="付款狀態"
                      disabled={updatingId === o.id}
                      value={o.pay_status || 'unpaid'}
                      onChange={(e) => handleUpdatePayStatus(o.id, e.target.value)}
                      className="bg-slate-950 border border-slate-700 text-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      <option value="unpaid">待付款</option>
                      <option value="verifying">對帳中</option>
                      <option value="paid">已收款</option>
                    </select>

                    <select
                      aria-label="訂單進度"
                      disabled={updatingId === o.id}
                      value={currentStatusValue}
                      onChange={(e) => handleUpdateOrderStatus(o.id, e.target.value)}
                      className="bg-slate-950 border border-emerald-500/40 text-emerald-300 rounded-xl px-2.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      <option value="active">進行中</option>
                      <option value="pending_pay">待入帳</option>
                      <option value="preparing">準備出貨</option>
                      <option value="shipped">已出貨</option>
                      <option value="completed">已完成</option>
                      <option value="cancelled">已取消</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => handleCopyNotice(o)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedOrderId === o.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" /> 已複製
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> 複製匯款通知
                        </>
                      )}
                    </button>

                    <div className="text-right font-mono space-y-0.5">
                      <div className="text-[11px] text-slate-400">
                        小計 NT$ {o.subtotal.toLocaleString()} + 運費 NT$ {o.chargedShipping}
                        {o.couponDiscount > 0 ? ` - 折抵 NT$ ${o.couponDiscount}` : ''}
                      </div>
                      <div className="text-sm font-black text-white">
                        應收：NT$ {o.receivable.toLocaleString()}
                      </div>
                      <div className="text-xs font-bold text-emerald-400">
                        淨賺：NT$ {o.orderNetProfit.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 本單商品明細 */}
                <div className="bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3.5 space-y-2">
                  <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-emerald-400" /> 本單商品明細：
                  </div>

                  <div className="divide-y divide-slate-900">
                    {o.detailedItems.map((it, idx) => (
                      <div
                        key={idx}
                        className={`py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                          it.isFailed ? 'line-through text-slate-500' : 'text-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{it.name}</span>
                          <span className="text-slate-400 font-mono">× {it.qty}</span>
                          {it.variant && it.variant !== '單一規格' && (
                            <span className="text-[11px] bg-slate-900 text-slate-300 border border-slate-800 px-2 py-0.5 rounded">
                              規格：{it.variant}
                            </span>
                          )}
                          {it.isFailed && (
                            <span className="text-[10px] text-rose-400 no-underline">（缺貨）</span>
                          )}
                        </div>

                        <div className="font-mono text-xs flex flex-wrap items-center gap-3">
                          <span>售價 NT$ {it.lineTotal.toLocaleString()}</span>
                          <span className="text-amber-300">
                            (成本 NT$ {it.lineCost.toLocaleString()})
                          </span>
                          <span className="text-emerald-400 font-bold">
                            淨賺 NT$ {it.lineProfit.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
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