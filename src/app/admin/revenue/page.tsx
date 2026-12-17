'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { DollarSign, TrendingUp, RefreshCw, Ticket, Truck, ShoppingBag, Package } from 'lucide-react'

interface OrderRecord {
  id: string
  order_no?: string
  batch_id?: string | null
  line_name?: string
  buyer_name?: string
  customer_name?: string
  note?: string | null
  status?: string
  pay_status?: string
  total_amount?: number
  total_price?: number
  items?: any[]
  created_at: string
}

interface BatchRecord {
  id: string
  name: string
  status?: string
}

export default function AdminRevenuePage() {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [batches, setBatches] = useState<BatchRecord[]>([])
  const [productsMap, setProductsMap] = useState<Record<string, any>>({})
  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL')
  const [shippingFeeSetting, setShippingFeeSetting] = useState(60)
  const [thresholdSetting, setThresholdSetting] = useState(2000)
  const [isFreeShippingAllSetting, setIsFreeShippingAllSetting] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAllData()
  }, [])

  const fetchAllData = async () => {
    setLoading(true)
    try {
      const [{ data: ordData }, { data: batchData }, { data: prodData }, { data: settingsData }] = await Promise.all([
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('batches').select('*').order('created_at', { ascending: false }),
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
        setShippingFeeSetting(Number(settingsData.shipping_fee) || 60)
        setThresholdSetting(Number(settingsData.free_shipping_threshold) || 2000)
        setIsFreeShippingAllSetting(Boolean(settingsData.is_free_shipping_all))
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  // 取得單件商品的真實成本（優先比對商品的對應規格 cost，其次主商品 cost，最後訂單 item cost）
  const getItemUnitCost = (item: any): number => {
    const prod =
      (item.productId && productsMap[item.productId]) ||
      (item.id && productsMap[item.id]) ||
      Object.values(productsMap).find((p: any) => p.name === item.name)

    const targetVariantName = item.selectedVariant || item.variant || ''

    if (prod && Array.isArray(prod.variants) && prod.variants.length > 0 && targetVariantName) {
      const matched = prod.variants.find(
        (v: any) => typeof v === 'object' && v !== null && v.name === targetVariantName
      )
      if (matched && matched.cost !== undefined && matched.cost !== null && String(matched.cost) !== '') {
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

  const validOrders = orders.filter((ord) => {
    if (ord.status === 'cancelled') return false
    const items = Array.isArray(ord.items) ? ord.items : []
    const activeItems = items.filter((it: any) => it.status !== 'failed')
    return activeItems.length > 0
  })

  const filteredOrders =
    selectedBatchId === 'ALL'
      ? validOrders
      : validOrders.filter((ord) => ord.batch_id === selectedBatchId)

  const orderSummaries = filteredOrders.map((ord) => {
    const allItems = Array.isArray(ord.items) ? ord.items : []
    const activeItems = allItems.filter((it: any) => it.status !== 'failed')

    const itemsSubtotal = activeItems.reduce(
      (sum: number, it: any) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
      0
    )

    const totalCost = activeItems.reduce(
      (sum: number, it: any) => sum + getItemUnitCost(it) * (Number(it.quantity) || 1),
      0
    )

    const chargedShipping =
      itemsSubtotal === 0 || isFreeShippingAllSetting || itemsSubtotal >= thresholdSetting
        ? 0
        : shippingFeeSetting

    const absorbedShipping =
      itemsSubtotal > 0 && itemsSubtotal < thresholdSetting && chargedShipping === 0
        ? shippingFeeSetting
        : 0

    const couponDiscount = parseCouponDiscount(ord.note)

    const recordedTotal =
      ord.total_amount !== undefined && ord.total_amount !== null && Number(ord.total_amount) > 0
        ? Number(ord.total_amount)
        : ord.total_price !== undefined && ord.total_price !== null && Number(ord.total_price) > 0
        ? Number(ord.total_price)
        : Math.max(0, itemsSubtotal + chargedShipping - couponDiscount)

    const netProfit = itemsSubtotal - totalCost - couponDiscount - absorbedShipping

    const batchName =
      batches.find((b) => b.id === ord.batch_id)?.name ||
      ord.note?.split(' (')[0] ||
      '未指定批次'

    const detailedItems = allItems.map((it: any) => {
      const qty = Number(it.quantity) || 1
      const unitPrice = Number(it.price) || 0
      const unitCost = getItemUnitCost(it)
      const isFailed = it.status === 'failed'
      return {
        name: it.name || '未命名商品',
        variant: it.selectedVariant || it.variant || '',
        qty,
        unitPrice,
        subtotal: unitPrice * qty,
        totalItemCost: unitCost * qty,
        isFailed
      }
    })

    return {
      ...ord,
      batchName,
      itemsSubtotal,
      totalCost,
      chargedShipping,
      absorbedShipping,
      couponDiscount,
      recordedTotal,
      netProfit,
      detailedItems
    }
  })

  const totalRevenue = orderSummaries.reduce((s, o) => s + o.recordedTotal, 0)
  const totalCostSum = orderSummaries.reduce((s, o) => s + o.totalCost, 0)
  const totalNetProfit = orderSummaries.reduce((s, o) => s + o.netProfit, 0)
  const totalCouponDiscount = orderSummaries.reduce((s, o) => s + o.couponDiscount, 0)
  const totalAbsorbedShipping = orderSummaries.reduce((s, o) => s + o.absorbedShipping, 0)

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <DollarSign className="w-5 h-5 text-emerald-400" />
            營收與毛利戰情室
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            即時追蹤各個連線批次的總營收、各規格實際進貨成本與實估淨賺（已扣除優惠讓利與自行吸收免運成本）。
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAllData}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
        >
          <RefreshCw className="w-3.5 h-3.5 text-emerald-400" /> 重新整理數據
        </button>
      </div>

      {/* 批次下拉選單 */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
        <label htmlFor="batch-select" className="text-xs font-bold text-slate-300 whitespace-nowrap">
          選擇要分析的批次：
        </label>
        <select
          id="batch-select"
          value={selectedBatchId}
          onChange={(e) => setSelectedBatchId(e.target.value)}
          className="w-full sm:w-80 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white font-bold focus:outline-none focus:border-emerald-400 cursor-pointer"
        >
          <option value="ALL">全部批次總覽 ({validOrders.length} 筆)</option>
          {batches.map((b) => {
            const count = validOrders.filter((o) => o.batch_id === b.id).length
            return (
              <option key={b.id} value={b.id}>
                {b.name} ({count} 筆)
              </option>
            )
          })}
        </select>
      </div>

      {/* 數據卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> 總營收 (實收金額)
          </div>
          <div className="text-lg font-black text-white font-mono">
            NT$ {totalRevenue.toLocaleString()}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400" /> 總進貨成本
          </div>
          <div className="text-lg font-black text-amber-300 font-mono">
            NT$ {totalCostSum.toLocaleString()}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> 實估淨賺 (毛利-折扣-免運)
          </div>
          <div className={`text-lg font-black font-mono ${totalNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            NT$ {totalNetProfit.toLocaleString()}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Ticket className="w-3.5 h-3.5 text-rose-400" /> 優惠讓利總額
          </div>
          <div className="text-lg font-black text-rose-300 font-mono">
            NT$ {totalCouponDiscount.toLocaleString()}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Truck className="w-3.5 h-3.5 text-sky-400" /> 免運吸收成本
          </div>
          <div className="text-lg font-black text-sky-300 font-mono">
            NT$ {totalAbsorbedShipping.toLocaleString()}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-[11px] text-slate-400">有效訂單數</div>
          <div className="text-lg font-black text-white font-mono">
            {orderSummaries.length} 筆
          </div>
        </div>
      </div>

      {/* 營收明細紀錄 */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
        <h2 className="text-sm font-black text-white flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" /> 營收明細紀錄
        </h2>

        {loading ? (
          <div className="text-center py-12 text-xs text-slate-500">載入營收數據中...</div>
        ) : orderSummaries.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-500">目前沒有符合條件的營收紀錄</div>
        ) : (
          <div className="space-y-3">
            {orderSummaries.map((o) => {
              const buyerLabel = o.line_name || o.buyer_name || o.customer_name || '未具名買家'
              return (
                <div
                  key={o.id}
                  className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{buyerLabel}</span>
                        <span className="text-[11px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg font-bold">
                          {o.batchName}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {new Date(o.created_at).toLocaleString('zh-TW')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        訂單編號：{o.order_no || o.id} ｜ 進貨成本 NT$ {o.totalCost.toLocaleString()}
                        {o.chargedShipping > 0 ? ` ｜ 運費 NT$ ${o.chargedShipping}` : ''}
                        {o.couponDiscount > 0 ? ` ｜ 折抵 NT$ ${o.couponDiscount}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-6 sm:text-right font-mono">
                      <div>
                        <div className="text-[10px] text-slate-400">實收營收</div>
                        <div className="text-sm font-black text-white">
                          NT$ {o.recordedTotal.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">真實淨賺</div>
                        <div className={`text-sm font-black ${o.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          NT$ {o.netProfit.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 商品明細列表 */}
                  {o.detailedItems.length > 0 && (
                    <div className="border-t border-slate-800/80 pt-2.5 space-y-1.5">
                      <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-emerald-400" /> 商品明細
                      </div>
                      <div className="divide-y divide-slate-900">
                        {o.detailedItems.map((it, idx) => (
                          <div
                            key={idx}
                            className={`py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                              it.isFailed ? 'line-through text-slate-500' : 'text-slate-200'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{it.name}</span>
                              {it.variant && it.variant !== '單一規格' && (
                                <span className="text-[11px] bg-slate-900 text-emerald-300 border border-slate-800 px-2 py-0.5 rounded">
                                  {it.variant}
                                </span>
                              )}
                              <span className="text-slate-400 font-mono">x {it.qty}</span>
                              {it.isFailed && (
                                <span className="text-[10px] text-rose-400 no-underline">（缺貨不計）</span>
                              )}
                            </div>

                            <div className="font-mono text-[11px] flex items-center gap-4">
                              <span className="text-amber-300/90">成本 NT$ {it.totalItemCost.toLocaleString()}</span>
                              <span className="text-white font-bold">小計 NT$ {it.subtotal.toLocaleString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}