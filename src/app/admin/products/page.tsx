'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  Package,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Plus,
  X,
  Upload,
  Check
} from 'lucide-react'

interface EditableVariant {
  name: string
  price: string
  cost: string
}

interface ProductItem {
  id: string
  name: string
  price: number
  cost: number
  stock: number
  variants?: any[] | null
  image_url?: string | null
  image_urls?: string[] | null
  description?: string | null
  main_category?: string | null
  sub_category?: string | null
  batch_id?: string | null
  batch_name?: string | null
  is_active?: boolean | null
  created_at?: string
}

interface BatchItem {
  id: string
  name: string
  status?: string
}

const getEffectiveProductCost = (prod: ProductItem): number => {
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    const matchedCost = prod.variants.find(
      (v: any) =>
        typeof v === 'object' &&
        v !== null &&
        v.cost !== undefined &&
        v.cost !== null &&
        String(v.cost) !== '' &&
        Number(v.cost) > 0
    )
    if (matchedCost) return Number(matchedCost.cost) || 0
  }
  return Number(prod.cost) || 0
}

const getEffectiveProductPrice = (prod: ProductItem): number => {
  if (Number(prod.price) > 0) return Number(prod.price)
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    const firstPriced = prod.variants.find(
      (v: any) =>
        typeof v === 'object' &&
        v !== null &&
        v.price !== undefined &&
        v.price !== null &&
        String(v.price) !== '' &&
        Number(v.price) > 0
    )
    if (firstPriced) return Number(firstPriced.price) || 0
  }
  return 0
}

const normalizeVariantsForEdit = (
  variants: any[] | null | undefined,
  fallbackPrice: number,
  fallbackCost: number
): EditableVariant[] => {
  if (!Array.isArray(variants) || variants.length === 0) return []
  return variants
    .filter((v) => {
      const label = typeof v === 'string' ? v : v?.name
      return Boolean(label && label !== '單一規格')
    })
    .map((v) => {
      if (typeof v === 'string') {
        return {
          name: v,
          price: fallbackPrice > 0 ? String(fallbackPrice) : '',
          cost: fallbackCost > 0 ? String(fallbackCost) : ''
        }
      }
      return {
        name: v?.name || '',
        price:
          v?.price !== undefined && v?.price !== null && String(v.price) !== ''
            ? String(v.price)
            : fallbackPrice > 0
            ? String(fallbackPrice)
            : '',
        cost:
          v?.cost !== undefined && v?.cost !== null && String(v.cost) !== ''
            ? String(v.cost)
            : fallbackCost > 0
            ? String(fallbackCost)
            : ''
      }
    })
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductItem[]>([])
  const [batches, setBatches] = useState<BatchItem[]>([])
  const [loading, setLoading] = useState(true)

  const [mainFilter, setMainFilter] = useState<'ALL' | 'overseas' | 'selected'>('ALL')
  const [batchFilter, setBatchFilter] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [toastMsg, setToastMsg] = useState('')

  // 編輯 Modal 狀態
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editCost, setEditCost] = useState('')
  const [editStock, setEditStock] = useState('')
  const [editBatchId, setEditBatchId] = useState('')
  const [editMainCategory, setEditMainCategory] = useState<'overseas' | 'selected'>('overseas')
  const [editSubCategory, setEditSubCategory] = useState('limited')
  const [editDescription, setEditDescription] = useState('')
  const [editVariants, setEditVariants] = useState<EditableVariant[]>([])
  const [editImageUrls, setEditImageUrls] = useState<string[]>([])
  const [newImageUrl, setNewImageUrl] = useState('')
  const [uploadingImg, setUploadingImg] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 3000)
  }

  const fetchData = async () => {
    setLoading(true)
    try {
      const [{ data: prodData, error: prodErr }, { data: batchData }] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('batches').select('id, name, status').order('created_at', { ascending: false })
      ])

      if (prodErr) throw prodErr

      const endedBatchIds = new Set(
        (batchData || []).filter((b: BatchItem) => b.status === 'ended').map((b: BatchItem) => b.id)
      )

      const activeList = (prodData || []).filter(
        (p: ProductItem) => !p.batch_id || !endedBatchIds.has(p.batch_id)
      )

      setProducts(activeList)
      setBatches(batchData || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleToggleActive = async (prod: ProductItem) => {
    const nextActive = prod.is_active === false ? true : false
    try {
      const { error } = await supabase
        .from('products')
        .update({ is_active: nextActive })
        .eq('id', prod.id)
      if (error) throw error

      setProducts(products.map((p) => (p.id === prod.id ? { ...p, is_active: nextActive } : p)))
      showToast(nextActive ? `已重新上架：${prod.name}` : `已下架：${prod.name}`)
    } catch (err) {
      console.error(err)
      alert('更新上下架狀態失敗')
    }
  }

  const handleDeleteProduct = async (prod: ProductItem) => {
    if (!confirm(`確定要永久刪除「${prod.name}」嗎？`)) return
    try {
      const { error } = await supabase.from('products').delete().eq('id', prod.id)
      if (error) throw error

      setProducts(products.filter((p) => p.id !== prod.id))
      showToast(`已刪除：${prod.name}`)
    } catch (err) {
      console.error(err)
      alert('刪除商品失敗')
    }
  }

  const openEditModal = (prod: ProductItem) => {
    const effPrice = getEffectiveProductPrice(prod)
    const effCost = getEffectiveProductCost(prod)

    setEditingProduct(prod)
    setEditName(prod.name || '')
    setEditPrice(prod.price ? String(prod.price) : effPrice > 0 ? String(effPrice) : '')
    setEditCost(prod.cost ? String(prod.cost) : effCost > 0 ? String(effCost) : '')
    setEditStock(String(prod.stock ?? 999))
    setEditBatchId(prod.batch_id || '')
    setEditMainCategory(prod.main_category === 'selected' ? 'selected' : 'overseas')
    setEditSubCategory(prod.sub_category || (prod.main_category === 'selected' ? 'ambient' : 'limited'))
    setEditDescription(prod.description || '')
    setEditVariants(normalizeVariantsForEdit(prod.variants, effPrice, effCost))

    const imgs =
      Array.isArray(prod.image_urls) && prod.image_urls.length > 0
        ? prod.image_urls.filter(Boolean)
        : prod.image_url
        ? [prod.image_url]
        : []
    setEditImageUrls(imgs)
    setNewImageUrl('')
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingImg(true)
    try {
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.jpg`
      const { error } = await supabase.storage
        .from('product-images')
        .upload(fileName, file, { upsert: true })
      if (error) throw error

      const { data } = supabase.storage.from('product-images').getPublicUrl(fileName)
      if (data?.publicUrl) {
        setEditImageUrls([...editImageUrls, data.publicUrl])
      }
    } catch (err) {
      console.error(err)
      alert('圖片上傳失敗')
    } finally {
      setUploadingImg(false)
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingProduct) return

    const validVariants = editVariants.filter((v) => v.name.trim() !== '')
    if (validVariants.length === 0 && editPrice.trim() === '') {
      alert('單一品項請填寫售價，或多規格商品請至少填寫一組規格名稱與售價')
      return
    }

    setSaving(true)
    try {
      const firstVariantPrice = validVariants.find((v) => v.price.trim() !== '')
      const firstVariantCost = validVariants.find((v) => v.cost.trim() !== '')

      const resolvedPrice =
        editPrice.trim() !== ''
          ? Number(editPrice)
          : firstVariantPrice
          ? Number(firstVariantPrice.price)
          : 0

      const resolvedCost =
        editCost.trim() !== ''
          ? Number(editCost)
          : firstVariantCost
          ? Number(firstVariantCost.cost)
          : 0

      const variantsPayload =
        validVariants.length > 0
          ? validVariants.map((v) => ({
              name: v.name.trim(),
              price: v.price.trim() !== '' ? Number(v.price) : resolvedPrice,
              cost: v.cost.trim() !== '' ? Number(v.cost) : resolvedCost
            }))
          : [{ name: '單一規格', price: resolvedPrice, cost: resolvedCost }]

      const matchedBatch = batches.find((b) => b.id === editBatchId)
      const resolvedBatchName = matchedBatch
        ? matchedBatch.name
        : editingProduct.batch_name ||
          (editMainCategory === 'selected' ? '嚴選好物' : '海外代購')

      const updatedPayload = {
        name: editName.trim(),
        price: resolvedPrice,
        cost: resolvedCost,
        stock: Number(editStock) || 0,
        batch_id: editBatchId || null,
        batch_name: resolvedBatchName,
        main_category: editMainCategory,
        sub_category: editSubCategory,
        description: editDescription.trim() || null,
        variants: variantsPayload,
        image_urls: editImageUrls,
        image_url: editImageUrls.length > 0 ? editImageUrls[0] : null
      }

      const { error } = await supabase
        .from('products')
        .update(updatedPayload)
        .eq('id', editingProduct.id)

      if (error) throw error

      setProducts(
        products.map((p) => (p.id === editingProduct.id ? { ...p, ...updatedPayload } : p))
      )
      setEditingProduct(null)
      showToast(`已更新商品：${updatedPayload.name}`)
    } catch (err: any) {
      console.error(err)
      alert(`儲存失敗：${err.message || '未知錯誤'}`)
    } finally {
      setSaving(false)
    }
  }

  const overseasCount = products.filter((p) => p.main_category !== 'selected').length
  const selectedCount = products.filter((p) => p.main_category === 'selected').length

  const filteredProducts = products.filter((p) => {
    if (mainFilter === 'overseas' && p.main_category === 'selected') return false
    if (mainFilter === 'selected' && p.main_category !== 'selected') return false
    if (batchFilter !== 'ALL' && p.batch_id !== batchFilter) return false
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase()
      const matchName = (p.name || '').toLowerCase().includes(q)
      const matchBatch = (p.batch_name || '').toLowerCase().includes(q)
      if (!matchName && !matchBatch) return false
    }
    return true
  })

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-black text-white flex items-center gap-2.5">
          <Package className="w-5 h-5 text-emerald-400" />
          商品管理中心
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          統一檢視與管理所有海外代購與 7-11 嚴選好物商品（各規格獨立售價與成本已同步顯示與可編輯）。
        </p>
      </div>

      {toastMsg && (
        <div className="bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" /> {toastMsg}
        </div>
      )}

      {/* 統計卡片 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setMainFilter('ALL')}
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            mainFilter === 'ALL'
              ? 'bg-slate-900 border-emerald-500/60 shadow'
              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-xs text-slate-400">全部商品</div>
          <div className="text-lg font-black text-white mt-1">{products.length} 項</div>
        </button>

        <button
          type="button"
          onClick={() => setMainFilter('overseas')}
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            mainFilter === 'overseas'
              ? 'bg-slate-900 border-blue-500/60 shadow'
              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-xs text-blue-400">海外代購</div>
          <div className="text-lg font-black text-white mt-1">{overseasCount} 項</div>
        </button>

        <button
          type="button"
          onClick={() => setMainFilter('selected')}
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            mainFilter === 'selected'
              ? 'bg-slate-900 border-emerald-500/60 shadow'
              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-xs text-emerald-400">嚴選好物</div>
          <div className="text-lg font-black text-white mt-1">{selectedCount} 項</div>
        </button>
      </div>

      {/* 搜尋與批次篩選 */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="搜尋商品名稱或批次..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
          />
        </div>

        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 cursor-pointer"
        >
          <option value="ALL">全部批次</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* 商品列表 */}
      {loading ? (
        <div className="text-center py-16 text-xs text-slate-500">載入商品中...</div>
      ) : filteredProducts.length === 0 ? (
        <div className="text-center py-16 text-xs text-slate-500">沒有符合條件的商品</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((prod) => {
            const imgs =
              Array.isArray(prod.image_urls) && prod.image_urls.length > 0
                ? prod.image_urls.filter(Boolean)
                : prod.image_url
                ? [prod.image_url]
                : []

            const displayPrice = getEffectiveProductPrice(prod)
            const displayCost = getEffectiveProductCost(prod)

            const visibleVariants = Array.isArray(prod.variants)
              ? prod.variants.filter((v: any) => {
                  const n = typeof v === 'string' ? v : v?.name
                  return Boolean(n && n !== '單一規格')
                })
              : []

            const isInactive = prod.is_active === false

            return (
              <div
                key={prod.id}
                className={`bg-slate-900 border rounded-3xl p-4 flex flex-col justify-between gap-4 transition ${
                  isInactive ? 'border-slate-800/60 opacity-65' : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] bg-slate-800 text-emerald-300 px-2.5 py-1 rounded-lg font-bold truncate">
                      {prod.batch_name || (prod.main_category === 'selected' ? '嚴選好物' : '海外代購')}
                    </span>
                    {isInactive && (
                      <span className="text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded-full font-bold">
                        已下架
                      </span>
                    )}
                  </div>

                  <div className="flex gap-3 items-start">
                    <div className="relative shrink-0">
                      {imgs.length > 0 ? (
                        <img
                          src={imgs[0]}
                          alt={prod.name}
                          className="w-16 h-16 rounded-2xl object-cover border border-slate-800"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center text-[10px] text-slate-600">
                          無圖
                        </div>
                      )}
                      {imgs.length > 1 && (
                        <span className="absolute -bottom-1.5 -right-1.5 bg-sky-500 text-slate-950 text-[10px] font-black px-1.5 py-0.5 rounded-full">
                          {imgs.length}張
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <h2 className="text-sm font-bold text-white line-clamp-2">{prod.name}</h2>
                      <div className="text-xs font-mono">
                        <span className="text-emerald-400 font-bold">
                          售 NT$ {displayPrice.toLocaleString()}
                        </span>
                        <span className="text-slate-500 mx-1.5">/</span>
                        <span className="text-amber-300 font-bold">
                          成本 NT$ {displayCost.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {visibleVariants.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {visibleVariants.map((v: any, idx: number) => {
                        const vName = typeof v === 'string' ? v : v?.name
                        const vPrice =
                          typeof v === 'object' && v?.price !== undefined && v?.price !== ''
                            ? Number(v.price)
                            : displayPrice
                        const vCost =
                          typeof v === 'object' && v?.cost !== undefined && v?.cost !== ''
                            ? Number(v.cost)
                            : displayCost

                        return (
                          <span
                            key={idx}
                            className="text-[11px] bg-slate-950 border border-slate-800 text-slate-200 px-2.5 py-1 rounded-xl font-mono"
                          >
                            {vName}{' '}
                            <span className="text-emerald-400">(NT${vPrice.toLocaleString()})</span>{' '}
                            <span className="text-amber-300/90">[本${vCost.toLocaleString()}]</span>
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(prod)}
                    className="py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    {isInactive ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-400" /> 上架
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-amber-400" /> 單獨下架
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(prod)}
                    className="py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> 編輯
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(prod)}
                    className="py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 刪除
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 編輯 Modal */}
      {editingProduct && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveEdit}
            className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" /> 編輯商品、規格售價與成本
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">商品名稱</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">預設售價 (NT$)</label>
                <input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-amber-300">預設成本 (NT$)</label>
                <input
                  type="number"
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-amber-300 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">庫存數量</label>
                <input
                  type="number"
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* 多規格售價與成本編輯 */}
            <div className="space-y-2 p-3 bg-slate-950/70 border border-slate-800 rounded-2xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">多規格售價與成本</span>
                <button
                  type="button"
                  onClick={() => setEditVariants([...editVariants, { name: '', price: '', cost: '' }])}
                  className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 新增規格
                </button>
              </div>

              {editVariants.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-1.5 items-center bg-slate-900 p-1.5 rounded-xl border border-slate-800"
                >
                  <input
                    type="text"
                    placeholder="規格名稱"
                    value={row.name}
                    onChange={(e) => {
                      const next = [...editVariants]
                      next[idx] = { ...next[idx], name: e.target.value }
                      setEditVariants(next)
                    }}
                    className="col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                  />
                  <input
                    type="number"
                    placeholder="售價"
                    value={row.price}
                    onChange={(e) => {
                      const next = [...editVariants]
                      next[idx] = { ...next[idx], price: e.target.value }
                      setEditVariants(next)
                    }}
                    className="col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono"
                  />
                  <input
                    type="number"
                    placeholder="成本"
                    value={row.cost}
                    onChange={(e) => {
                      const next = [...editVariants]
                      next[idx] = { ...next[idx], cost: e.target.value }
                      setEditVariants(next)
                    }}
                    className="col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-amber-300 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setEditVariants(editVariants.filter((_, i) => i !== idx))}
                    className="col-span-1 text-slate-500 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">所屬批次</label>
                <select
                  value={editBatchId}
                  onChange={(e) => setEditBatchId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
                >
                  <option value="">無指定批次</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">主分類</label>
                <select
                  value={editMainCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value as 'overseas' | 'selected'
                    setEditMainCategory(nextCat)
                    setEditSubCategory(nextCat === 'selected' ? 'ambient' : 'limited')
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
                >
                  <option value="overseas">海外代購</option>
                  <option value="selected">嚴選好物</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">商品說明</label>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 resize-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300">商品圖片</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <label className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700">
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{uploadingImg ? '上傳中...' : '選擇圖片'}</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                <div className="flex-1 flex gap-2">
                  <input
                    type="url"
                    placeholder="貼上圖片網址 https://..."
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newImageUrl.trim()) return
                      setEditImageUrls([...editImageUrls, newImageUrl.trim()])
                      setNewImageUrl('')
                    }}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    + 新增
                  </button>
                </div>
              </div>

              {editImageUrls.length > 0 && (
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {editImageUrls.map((url, idx) => (
                    <div key={idx} className="relative h-16 rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setEditImageUrls(editImageUrls.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 bg-rose-600 text-white p-0.5 rounded-full cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImg}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                {saving ? '儲存中...' : '儲存修改'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}