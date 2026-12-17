'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Zap, Plus, Check, Layers, Image as ImageIcon, Tag, DollarSign, Upload, FileText, Trash2, Send, CheckSquare, Square, Box, Edit3, X, Globe } from 'lucide-react'

interface Batch {
  id: string
  name: string
  status?: string
}

export interface VariantRow {
  name: string
  price: string
  cost: string
}

interface DraftProduct {
  id: string
  name: string
  price: number
  cost: number
  stock: number
  variants: (VariantRow | string | { name: string; price?: number; cost?: number })[]
  image_url: string | null
  image_urls?: string[] | null
  description: string | null
  main_category: 'overseas' | 'selected'
  sub_category: 'limited' | 'international' | 'ambient' | 'refrigerated' | 'frozen'
  batch_id: string | null
  batch_name: string
}

const normalizeVariantsToRows = (
  variants: DraftProduct['variants'] | undefined,
  fallbackPrice: number | string,
  fallbackCost: number | string
): VariantRow[] => {
  if (!Array.isArray(variants) || variants.length === 0) return []
  const filtered = variants.filter((v) => {
    const n = typeof v === 'string' ? v : v?.name
    return Boolean(n && n !== '單一規格')
  })
  return filtered.map((v) => {
    if (typeof v === 'string') {
      return {
        name: v,
        price: fallbackPrice !== undefined && fallbackPrice !== null && String(fallbackPrice) !== '0' ? String(fallbackPrice) : '',
        cost: fallbackCost !== undefined && fallbackCost !== null && String(fallbackCost) !== '0' ? String(fallbackCost) : ''
      }
    }
    return {
      name: v.name || '',
      price: v.price !== undefined && v.price !== null && String(v.price) !== '' ? String(v.price) : '',
      cost: v.cost !== undefined && v.cost !== null && String(v.cost) !== '' ? String(v.cost) : ''
    }
  })
}

const resolvePricingForSave = (
  rawPrice: string,
  rawCost: string,
  rows: VariantRow[]
) => {
  const validRows = rows.filter((r) => r.name.trim() !== '')

  if (validRows.length > 0) {
    const firstWithPrice = validRows.find((r) => r.price.trim() !== '')
    const firstWithCost = validRows.find((r) => r.cost.trim() !== '')

    const basePrice =
      rawPrice.trim() !== ''
        ? Number(rawPrice)
        : firstWithPrice
        ? Number(firstWithPrice.price)
        : 0

    const baseCost =
      rawCost.trim() !== ''
        ? Number(rawCost)
        : firstWithCost
        ? Number(firstWithCost.cost)
        : 0

    const variantsPayload = validRows.map((r) => ({
      name: r.name.trim(),
      price: r.price.trim() !== '' ? Number(r.price) : basePrice,
      cost: r.cost.trim() !== '' ? Number(r.cost) : baseCost
    }))

    return { finalPrice: basePrice, finalCost: baseCost, variantsPayload }
  }

  const singlePrice = rawPrice.trim() !== '' ? Number(rawPrice) : 0
  const singleCost = rawCost.trim() !== '' ? Number(rawCost) : 0

  return {
    finalPrice: singlePrice,
    finalCost: singleCost,
    variantsPayload: [{ name: '單一規格', price: singlePrice, cost: singleCost }]
  }
}

export default function QuickAddPage() {
  const [topTab, setTopTab] = useState<'form' | 'drafts'>('form')

  const [mainCategory, setMainCategory] = useState<'overseas' | 'selected'>('overseas')
  const [subCategory, setSubCategory] = useState<string>('limited')

  const [batches, setBatches] = useState<Batch[]>([])
  const [selectedBatchId, setSelectedBatchId] = useState<string>('')
  
  const [showNewBatchInput, setShowNewBatchInput] = useState(false)
  const [newBatchName, setNewBatchName] = useState('')

  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [cost, setCost] = useState('')
  const [stock, setStock] = useState('99')
  const [variantRows, setVariantRows] = useState<VariantRow[]>([])
  const [imageUrls, setImageUrls] = useState<string[]>([])
  const [newImageUrlInput, setNewImageUrlInput] = useState('')
  const [description, setDescription] = useState('')
  
  const [uploadingImage, setUploadingImage] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [loading, setLoading] = useState(false)
  
  const [drafts, setDrafts] = useState<DraftProduct[]>([])
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([])
  const [batchPublishing, setBatchPublishing] = useState(false)
  const [loadingDrafts, setLoadingDrafts] = useState(false)

  const [editingDraft, setEditingDraft] = useState<DraftProduct | null>(null)
  const [editName, setEditName] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editCost, setEditCost] = useState('')
  const [editStock, setEditStock] = useState('')
  const [editVariantRows, setEditVariantRows] = useState<VariantRow[]>([])
  const [editDescription, setEditDescription] = useState('')
  const [editImageUrls, setEditImageUrls] = useState<string[]>([])
  const [editNewUrlInput, setEditNewUrlInput] = useState('')
  const [updatingDraft, setUpdatingDraft] = useState(false)

  useEffect(() => {
    fetchBatches()
    fetchDrafts()
  }, [])

  const fetchBatches = async () => {
    const { data } = await supabase
      .from('batches')
      .select('id, name, status')
      .order('created_at', { ascending: false })

    if (data && data.length > 0) {
      const activeBatches = data.filter(b => b.status !== 'ended')
      setBatches(activeBatches)
      if (activeBatches.length > 0) {
        setSelectedBatchId(activeBatches[0].id)
      } else {
        setSelectedBatchId('')
      }
    } else {
      setBatches([])
      setSelectedBatchId('')
    }
  }

  const fetchDrafts = async () => {
    setLoadingDrafts(true)
    try {
      const { data, error } = await supabase
        .from('product_drafts')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      if (data) {
        setDrafts(data)
        setSelectedDraftIds(data.map((d: DraftProduct) => d.id))
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingDrafts(false)
    }
  }

  const handleMainCategoryChange = (cat: 'overseas' | 'selected') => {
    setMainCategory(cat)
    if (cat === 'overseas') setSubCategory('limited')
    else if (cat === 'selected') setSubCategory('ambient')
  }

  const compressImage = (file: File): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.readAsDataURL(file)
      reader.onload = (event) => {
        const img = new Image()
        img.src = event.target?.result as string
        img.onload = () => {
          const canvas = document.createElement('canvas')
          let width = img.width
          let height = img.height
          const MAX_WIDTH = 1000
          const MAX_HEIGHT = 1000

          if (width > height) {
            if (width > MAX_WIDTH) {
              height = Math.round((height * MAX_WIDTH) / width)
              width = MAX_WIDTH
            }
          } else {
            if (height > MAX_HEIGHT) {
              width = Math.round((height * MAX_HEIGHT) / height)
              height = MAX_HEIGHT
            }
          }

          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          ctx?.drawImage(img, 0, 0, width, height)

          canvas.toBlob(
            (blob) => {
              if (blob) resolve(blob)
              else reject(new Error('Canvas blob compression failed'))
            },
            'image/jpeg',
            0.85
          )
        }
        img.onerror = (error) => reject(error)
      }
      reader.onerror = (error) => reject(error)
    })
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEditing = false) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const file = files[0]
    setUploadingImage(true)

    try {
      const compressedBlob = await compressImage(file)
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.jpg`

      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(fileName, compressedBlob, {
          contentType: 'image/jpeg',
          upsert: true
        })

      if (uploadError) {
        alert('圖片上傳失敗，請改用貼上網址！')
        setUploadingImage(false)
        return
      }

      const { data: publicURLData } = supabase.storage
        .from('product-images')
        .getPublicUrl(fileName)

      if (publicURLData?.publicUrl) {
        if (isEditing) {
          setEditImageUrls([...editImageUrls, publicURLData.publicUrl])
        } else {
          setImageUrls([...imageUrls, publicURLData.publicUrl])
        }
      }
    } catch (err: any) {
      console.error(err)
      alert('圖片壓縮或上傳發生錯誤')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleAddImageUrl = (isEditing = false) => {
    if (isEditing) {
      if (!editNewUrlInput.trim()) return
      setEditImageUrls([...editImageUrls, editNewUrlInput.trim()])
      setEditNewUrlInput('')
    } else {
      if (!newImageUrlInput.trim()) return
      setImageUrls([...imageUrls, newImageUrlInput.trim()])
      setNewImageUrlInput('')
    }
  }

  const handleRemoveImage = (indexToRemove: number, isEditing = false) => {
    if (isEditing) {
      setEditImageUrls(editImageUrls.filter((_, idx) => idx !== indexToRemove))
    } else {
      setImageUrls(imageUrls.filter((_, idx) => idx !== indexToRemove))
    }
  }

  const handleCreateBatch = async () => {
    if (!newBatchName.trim()) {
      alert('請輸入批次名稱')
      return
    }

    try {
      const { data, error } = await supabase
        .from('batches')
        .insert([{ name: newBatchName.trim(), status: 'active' }])
        .select()

      if (error) throw error

      if (data && data[0]) {
        setBatches([data[0], ...batches])
        setSelectedBatchId(data[0].id)
        setNewBatchName('')
        setShowNewBatchInput(false)
      }
    } catch (err: any) {
      console.error(err)
      alert(`新增批次失敗：${err.message || '未知錯誤'}`)
    }
  }

  const resolveTargetBatchInfo = () => {
    const selectedBatch = batches.find(b => b.id === selectedBatchId)
    if (selectedBatch) {
      return { batchId: selectedBatch.id, batchName: selectedBatch.name }
    }

    if (mainCategory === 'selected') {
      const subName = subCategory === 'ambient' ? '常溫好物' : subCategory === 'refrigerated' ? '冷藏好物' : '冷凍好物'
      return { batchId: null, batchName: subName }
    }
    return { batchId: null, batchName: subCategory === 'international' ? '各國連線' : '限時下單' }
  }

  const validateBeforeSave = (rawPrice: string, rows: VariantRow[]) => {
    if (!name.trim()) {
      alert('請輸入商品名稱')
      return false
    }
    const validRows = rows.filter((r) => r.name.trim() !== '')
    if (validRows.length === 0 && rawPrice.trim() === '') {
      alert('單一品項請填寫「預設售價」（若為多規格商品，請在下方新增規格並填入各自售價）')
      return false
    }
    return true
  }

  const resetFormFields = () => {
    setName('')
    setPrice('')
    setCost('')
    setVariantRows([])
    setImageUrls([])
    setDescription('')
  }

  const handleDirectPublish = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateBeforeSave(price, variantRows)) return

    setLoading(true)
    try {
      const batchInfo = resolveTargetBatchInfo()
      const { finalPrice, finalCost, variantsPayload } = resolvePricingForSave(price, cost, variantRows)

      const productData = {
        name: name.trim(),
        price: finalPrice,
        cost: finalCost,
        stock: 9999,
        variants: variantsPayload,
        image_urls: imageUrls,
        image_url: imageUrls.length > 0 ? imageUrls[0] : null,
        description: description.trim() || null,
        main_category: mainCategory,
        sub_category: subCategory,
        batch_id: batchInfo.batchId,
        batch_name: batchInfo.batchName,
        is_active: true
      }

      const { error } = await supabase.from('products').insert([productData])
      if (error) throw error

      setSuccessMsg(`🚀 成功上架商品：${name.trim()} (${batchInfo.batchName})！`)
      resetFormFields()

      setTimeout(() => setSuccessMsg(''), 4000)
    } catch (err: any) {
      console.error(err)
      alert(`上架失敗：${err.message || '未知錯誤'}`)
    } finally {
      setLoading(false)
    }
  }

  const handleAddToDrafts = async () => {
    if (!validateBeforeSave(price, variantRows)) return

    const batchInfo = resolveTargetBatchInfo()
    const { finalPrice, finalCost, variantsPayload } = resolvePricingForSave(price, cost, variantRows)

    const newDraftData = {
      name: name.trim(),
      price: finalPrice,
      cost: finalCost,
      stock: 9999,
      variants: variantsPayload,
      image_urls: imageUrls,
      image_url: imageUrls.length > 0 ? imageUrls[0] : null,
      description: description.trim() || null,
      main_category: mainCategory,
      sub_category: subCategory,
      batch_id: batchInfo.batchId,
      batch_name: batchInfo.batchName
    }

    try {
      const { data, error } = await supabase
        .from('product_drafts')
        .insert([newDraftData])
        .select()

      if (error) throw error

      if (data && data[0]) {
        setDrafts([data[0], ...drafts])
        setSelectedDraftIds([...selectedDraftIds, data[0].id])
      }

      setSuccessMsg(`📦 已成功加入雲端草稿暫存 (${batchInfo.batchName})！`)
      resetFormFields()

      setTimeout(() => setSuccessMsg(''), 3000)
    } catch (err: any) {
      console.error(err)
      alert(`加入草稿失敗：${err.message || '未知錯誤'}`)
    }
  }

  const handleOpenEditDraft = (d: DraftProduct) => {
    setEditingDraft(d)
    setEditName(d.name || '')
    setEditPrice(d.price ? String(d.price) : '')
    setEditCost(d.cost ? String(d.cost) : '')
    setEditStock(String(d.stock || 99))
    setEditVariantRows(normalizeVariantsToRows(d.variants, d.price, d.cost))
    setEditDescription(d.description || '')
    
    let imgs: string[] = []
    if (Array.isArray(d.image_urls) && d.image_urls.length > 0) {
      imgs = d.image_urls.filter(Boolean)
    } else if (d.image_url) {
      imgs = [d.image_url]
    }
    setEditImageUrls(imgs)
    setEditNewUrlInput('')
  }

  const handleUpdateDraft = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingDraft) return

    const validRows = editVariantRows.filter((r) => r.name.trim() !== '')
    if (validRows.length === 0 && editPrice.trim() === '') {
      alert('單一品項請填寫「預設售價」（若為多規格商品，請在下方新增規格並填入各自售價）')
      return
    }

    setUpdatingDraft(true)
    try {
      const { finalPrice, finalCost, variantsPayload } = resolvePricingForSave(
        editPrice,
        editCost,
        editVariantRows
      )

      const updatedFields = {
        name: editName.trim(),
        price: finalPrice,
        cost: finalCost,
        stock: Number(editStock) || 99,
        variants: variantsPayload,
        description: editDescription.trim() || null,
        image_urls: editImageUrls,
        image_url: editImageUrls.length > 0 ? editImageUrls[0] : null,
      }

      const { error } = await supabase
        .from('product_drafts')
        .update(updatedFields)
        .eq('id', editingDraft.id)

      if (error) throw error

      setDrafts(drafts.map(d => d.id === editingDraft.id ? { ...d, ...updatedFields } : d))
      setSuccessMsg('🎉 草稿修改成功！')
      setTimeout(() => setSuccessMsg(''), 3000)
      setEditingDraft(null)
    } catch (err: any) {
      console.error(err)
      alert(`修改草稿失敗：${err.message || '未知錯誤'}`)
    } finally {
      setUpdatingDraft(false)
    }
  }

  const toggleSelectDraft = (id: string) => {
    if (selectedDraftIds.includes(id)) {
      setSelectedDraftIds(selectedDraftIds.filter(itemId => itemId !== id))
    } else {
      setSelectedDraftIds([...selectedDraftIds, id])
    }
  }

  const handleToggleSelectAll = () => {
    if (selectedDraftIds.length === drafts.length) {
      setSelectedDraftIds([])
    } else {
      setSelectedDraftIds(drafts.map(d => d.id))
    }
  }

  const handleRemoveDraft = async (id: string) => {
    try {
      await supabase.from('product_drafts').delete().eq('id', id)
      setDrafts(drafts.filter(d => d.id !== id))
      setSelectedDraftIds(selectedDraftIds.filter(itemId => itemId !== id))
    } catch (err) {
      console.error(err)
      alert('刪除草稿失敗')
    }
  }

  const handleClearAllDrafts = async () => {
    if (!confirm('確定要清空所有草稿嗎？')) return
    try {
      await supabase.from('product_drafts').delete().neq('id', '00000000-0000-0000-0000-000000000000')
      setDrafts([])
      setSelectedDraftIds([])
    } catch (err) {
      console.error(err)
    }
  }

  const handleBatchPublishSelected = async () => {
    const itemsToPublish = drafts.filter(d => selectedDraftIds.includes(d.id))
    if (itemsToPublish.length === 0) {
      alert('請先勾選想要上架的商品！')
      return
    }

    if (!confirm(`確定要將已勾選的 ${itemsToPublish.length} 項商品正式上架嗎？`)) return

    setBatchPublishing(true)
    try {
      const payload = itemsToPublish.map(d => {
        const imgs = Array.isArray(d.image_urls) && d.image_urls.length > 0 ? d.image_urls : (d.image_url ? [d.image_url] : [])
        const rows = normalizeVariantsToRows(d.variants, d.price, d.cost)
        const { finalPrice, finalCost, variantsPayload } = resolvePricingForSave(
          d.price ? String(d.price) : '',
          d.cost ? String(d.cost) : '',
          rows
        )

        return {
          name: d.name,
          price: finalPrice,
          cost: finalCost,
          stock: 9999,
          variants: variantsPayload,
          image_urls: imgs,
          image_url: imgs.length > 0 ? imgs[0] : null,
          description: d.description,
          main_category: d.main_category,
          sub_category: d.sub_category,
          batch_id: d.batch_id,
          batch_name: d.batch_name,
          is_active: true
        }
      })

      const { error: insertError } = await supabase.from('products').insert(payload)
      if (insertError) throw insertError

      const publishedIds = itemsToPublish.map(d => d.id)
      const { error: deleteError } = await supabase.from('product_drafts').delete().in('id', publishedIds)
      if (deleteError) throw deleteError

      setSuccessMsg(`🚀 成功正式上架已勾選的 ${itemsToPublish.length} 項商品！`)
      
      const remainingDrafts = drafts.filter(d => !publishedIds.includes(d.id))
      setDrafts(remainingDrafts)
      setSelectedDraftIds([])

      setTimeout(() => setSuccessMsg(''), 4000)
    } catch (err: any) {
      console.error(err)
      alert(`批次上架失敗：${err.message || '未知錯誤'}`)
    } finally {
      setBatchPublishing(false)
    }
  }

  const addVariantRow = (isEditing = false) => {
    const newRow: VariantRow = {
      name: '',
      price: '',
      cost: ''
    }
    if (isEditing) setEditVariantRows([...editVariantRows, newRow])
    else setVariantRows([...variantRows, newRow])
  }

  const updateVariantRow = (index: number, field: keyof VariantRow, value: string, isEditing = false) => {
    if (isEditing) {
      const next = [...editVariantRows]
      next[index] = { ...next[index], [field]: value }
      setEditVariantRows(next)
    } else {
      const next = [...variantRows]
      next[index] = { ...next[index], [field]: value }
      setVariantRows(next)
    }
  }

  const removeVariantRow = (index: number, isEditing = false) => {
    if (isEditing) setEditVariantRows(editVariantRows.filter((_, i) => i !== index))
    else setVariantRows(variantRows.filter((_, i) => i !== index))
  }

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-black text-white flex items-center gap-2.5">
          <Zap className="w-5 h-5 text-emerald-400" />
          全方位快速上架與雲端草稿同步
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          單一品項可使用上方預設售價與成本；多規格商品請在下方新增規格填寫各自售價與成本（上方改為選填）。
        </p>
      </div>

      {successMsg && (
        <div className="bg-emerald-950/40 border border-emerald-500/40 text-emerald-400 p-4 rounded-2xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4" /> {successMsg}
        </div>
      )}

      <div className="flex gap-3">
        <button
          onClick={() => setTopTab('form')}
          className={`flex-1 py-3 rounded-2xl text-xs font-bold transition cursor-pointer border flex items-center justify-center gap-2 ${
            topTab === 'form'
              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-md'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Zap className="w-4 h-4" /> ⚡ 快速上架填寫
        </button>
        <button
          onClick={() => setTopTab('drafts')}
          className={`flex-1 py-3 rounded-2xl text-xs font-bold transition cursor-pointer border flex items-center justify-center gap-2 relative ${
            topTab === 'drafts'
              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-md'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Box className="w-4 h-4" /> 📦 雲端草稿暫存區
          {drafts.length > 0 && (
            <span className="absolute right-3 bg-emerald-500 text-slate-950 text-[10px] px-2 py-0.5 rounded-full font-black">
              {drafts.length}
            </span>
          )}
        </button>
      </div>

      {topTab === 'form' ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-6 shadow-xl">
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-400" /> 1. 選擇上架主分類
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleMainCategoryChange('overseas')}
                className={`py-3.5 rounded-2xl text-xs font-bold transition cursor-pointer border flex items-center justify-center gap-2 ${
                  mainCategory === 'overseas'
                    ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Globe className="w-4 h-4" /> 海外代購
              </button>
              <button
                type="button"
                onClick={() => handleMainCategoryChange('selected')}
                className={`py-3.5 rounded-2xl text-xs font-bold transition cursor-pointer border flex items-center justify-center gap-2 ${
                  mainCategory === 'selected'
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-md'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Box className="w-4 h-4" /> 嚴選好物 (7-11 團購)
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-400" /> 2. 選擇子分類 / 溫層
            </label>
            {mainCategory === 'overseas' ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSubCategory('limited')}
                  className={`py-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    subCategory === 'limited'
                      ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ⏳ 限時下單
                </button>
                <button
                  type="button"
                  onClick={() => setSubCategory('international')}
                  className={`py-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    subCategory === 'international'
                      ? 'bg-blue-500/20 border-blue-500 text-blue-400 shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  🌍 各國連線
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setSubCategory('ambient')}
                  className={`py-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    subCategory === 'ambient'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  📦 常溫
                </button>
                <button
                  type="button"
                  onClick={() => setSubCategory('refrigerated')}
                  className={`py-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    subCategory === 'refrigerated'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-400 shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  🔥 冷藏
                </button>
                <button
                  type="button"
                  onClick={() => setSubCategory('frozen')}
                  className={`py-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    subCategory === 'frozen'
                      ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400 shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ❄️ 冷凍
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 p-4 bg-slate-950/60 border border-slate-800 rounded-2xl">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                📌 3. 選擇所屬團購 / 連線批次
              </label>
              <button
                type="button"
                onClick={() => setShowNewBatchInput(!showNewBatchInput)}
                className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> {showNewBatchInput ? '取消新增' : '建立新批次'}
              </button>
            </div>

            {showNewBatchInput && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  placeholder="輸入新批次名稱..."
                  value={newBatchName}
                  onChange={(e) => setNewBatchName(e.target.value)}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={handleCreateBatch}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  確認建立
                </button>
              </div>
            )}

            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
            >
              {batches.filter(b => b.status !== 'ended').length === 0 ? (
                <option value="">目前尚無進行中的批次，請點擊上方「建立新批次」</option>
              ) : (
                batches.filter(b => b.status !== 'ended').map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-400" /> 商品名稱
              </label>
              <input
                type="text"
                required
                placeholder="例如：PRESS BUTTER SAND焦糖奶油夾心餅乾"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> 預設售價 (單品必填/多規格選填)
                </label>
                <input
                  type="number"
                  placeholder="單品售價"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> 預設成本 (選填)
                </label>
                <input
                  type="number"
                  placeholder="單品成本"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-emerald-300 font-bold focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>
          </div>

          {/* 多規格與各自價格設定區 */}
          <div className="space-y-2.5 p-4 bg-slate-950/60 border border-slate-800 rounded-2xl">
            <div className="flex justify-between items-center">
              <div>
                <label className="text-xs font-bold text-slate-200 block">多規格與各自價格（多品項必填）</label>
                <span className="text-[10px] text-slate-400">
                  有多個規格（如 5入、9入、15入）請在此新增並填入各自售價與成本；單一品項可不新增。
                </span>
              </div>
              <button
                type="button"
                onClick={() => addVariantRow(false)}
                className="px-3 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> 新增規格
              </button>
            </div>

            {variantRows.length > 0 && (
              <div className="space-y-2 pt-1">
                {variantRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-900 p-2 rounded-xl border border-slate-800">
                    <input
                      type="text"
                      placeholder="規格名稱（例：5入）"
                      value={row.name}
                      onChange={(e) => updateVariantRow(idx, 'name', e.target.value, false)}
                      className="col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                    />
                    <input
                      type="number"
                      placeholder="售價 NT$"
                      value={row.price}
                      onChange={(e) => updateVariantRow(idx, 'price', e.target.value, false)}
                      className="col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-emerald-400 font-mono focus:outline-none focus:border-emerald-400"
                    />
                    <input
                      type="number"
                      placeholder="成本 NT$"
                      value={row.cost}
                      onChange={(e) => updateVariantRow(idx, 'cost', e.target.value, false)}
                      className="col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-300 font-mono focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => removeVariantRow(idx, false)}
                      className="col-span-1 text-slate-500 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                      title="移除此規格"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-400" /> 商品詳細說明 (選填)
            </label>
            <textarea
              rows={2}
              placeholder="請輸入商品介紹..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 resize-none"
            />
          </div>

          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-400" /> 商品照片管理 (可新增多張)
            </label>
            
            <div className="flex flex-col sm:flex-row gap-3 items-center">
              <label className="w-full sm:w-auto px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border border-slate-700">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>{uploadingImage ? '壓縮上傳中...' : '從相簿選擇圖片'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, false)}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>

              <div className="flex-1 w-full flex gap-2">
                <input
                  type="url"
                  placeholder="或貼上圖片網址 https://..."
                  value={newImageUrlInput}
                  onChange={(e) => setNewImageUrlInput(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => handleAddImageUrl(false)}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap"
                >
                  + 新增
                </button>
              </div>
            </div>

            {imageUrls.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5 pt-2">
                {imageUrls.map((url, index) => (
                  <div key={index} className="relative group bg-slate-950 border border-slate-800 rounded-xl overflow-hidden h-20">
                    <img src={url} alt={`預覽 ${index}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(index, false)}
                      className="absolute top-1 right-1 bg-rose-600 hover:bg-rose-500 text-white p-1 rounded-full shadow transition cursor-pointer"
                      title="刪除此張照片"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] px-1.5 rounded">
                      #{index + 1} {index === 0 ? '(主圖)' : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={loading || uploadingImage}
              onClick={handleDirectPublish}
              className="py-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-2xl text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <Zap className="w-4 h-4" /> {loading ? '上架中...' : '⚡ 立即直接上架'}
            </button>
            <button
              type="button"
              disabled={uploadingImage}
              onClick={handleAddToDrafts}
              className="py-4 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/40 font-black rounded-2xl text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <Box className="w-4 h-4" /> 📦 加入雲端草稿暫存
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
          <div className="flex justify-between items-center border-b border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-black text-emerald-400 flex items-center gap-2">
                📦 雲端草稿暫存區 ({drafts.length} 項)
              </h2>
              {drafts.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="text-xs text-slate-300 hover:text-white bg-slate-800 px-3 py-1 rounded-xl font-bold transition cursor-pointer"
                >
                  {selectedDraftIds.length === drafts.length ? '取消全選' : '全選所有暫存'}
                </button>
              )}
            </div>
            {drafts.length > 0 && (
              <button
                onClick={handleClearAllDrafts}
                className="text-xs text-rose-400 hover:underline cursor-pointer"
              >
                清空全部
              </button>
            )}
          </div>

          {loadingDrafts ? (
            <div className="text-center py-16 text-xs text-slate-500">同步雲端草稿中...</div>
          ) : drafts.length === 0 ? (
            <div className="text-center py-16 text-xs text-slate-500 space-y-2">
              <Box className="w-8 h-8 text-slate-600 mx-auto" />
              <p>目前雲端暫存區是空的，請先至「⚡ 快速上架填寫」加入商品！</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
                {drafts.map((d, index) => {
                  const isChecked = selectedDraftIds.includes(d.id)
                  const imgs = Array.isArray(d.image_urls) && d.image_urls.length > 0 ? d.image_urls : (d.image_url ? [d.image_url] : [])
                  const rows = normalizeVariantsToRows(d.variants, d.price, d.cost)

                  return (
                    <div
                      key={d.id}
                      onClick={() => toggleSelectDraft(d.id)}
                      className={`border rounded-2xl p-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                        isChecked
                          ? 'bg-emerald-950/20 border-emerald-500/50 shadow-md'
                          : 'bg-slate-950 border-slate-800 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleSelectDraft(d.id)
                          }}
                          className="text-emerald-400 focus:outline-none cursor-pointer"
                        >
                          {isChecked ? (
                            <CheckSquare className="w-5 h-5 text-emerald-400" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-600" />
                          )}
                        </button>

                        <span className="text-xs font-mono text-slate-500 w-5">#{index + 1}</span>
                        
                        {imgs.length > 0 ? (
                          <div className="relative">
                            <img src={imgs[0]} alt={d.name} className="w-11 h-11 rounded-xl object-cover border border-slate-800" />
                            {imgs.length > 1 && (
                              <span className="absolute -bottom-1.5 -right-1.5 bg-emerald-500 text-slate-950 font-bold text-[9px] px-1.5 py-0.5 rounded-full">
                                {imgs.length}張
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600 text-[10px]">無圖</div>
                        )}
                        <div>
                          <div className="text-xs font-bold text-white">{d.name}</div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                            {rows.length > 0 ? (
                              rows.map((r, rIdx) => (
                                <span key={rIdx} className="text-emerald-400 font-mono">
                                  {r.name} NT${r.price || d.price}
                                  {rIdx < rows.length - 1 ? ' / ' : ''}
                                </span>
                              ))
                            ) : (
                              <span className="text-emerald-400 font-mono font-bold">售 NT$ {d.price} / 成本 NT$ {d.cost}</span>
                            )}
                            <span>｜</span>
                            <span className="bg-slate-900 px-2 py-0.5 rounded text-[10px] text-emerald-300">{d.batch_name}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEditDraft(d)
                          }}
                          className="px-3 py-1.5 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> 編輯
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleRemoveDraft(d.id)
                          }}
                          className="text-slate-500 hover:text-rose-400 p-2 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <button
                type="button"
                disabled={batchPublishing || selectedDraftIds.length === 0}
                onClick={handleBatchPublishSelected}
                className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black rounded-2xl text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-xl"
              >
                <Send className="w-4 h-4" />
                {batchPublishing ? '上架中...' : `🚀 一鍵批次上架已勾選的 ${selectedDraftIds.length} 項商品`}
              </button>
            </div>
          )}
        </div>
      )}

      {editingDraft && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleUpdateDraft} className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                編輯草稿商品、規格價格與成本
              </h3>
              <button type="button" onClick={() => setEditingDraft(null)} className="text-slate-400 hover:text-slate-200 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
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

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300">預設售價 (單品必填/多規格選填)</label>
                  <input
                    type="number"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-emerald-400">預設成本 (選填)</label>
                  <input
                    type="number"
                    value={editCost}
                    onChange={(e) => setEditCost(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-emerald-300 font-bold focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="space-y-2 p-3 bg-slate-950/70 border border-slate-800 rounded-2xl">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-slate-200">多規格與各自價格</label>
                  <button
                    type="button"
                    onClick={addVariantRow.bind(null, true)}
                    className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> 新增規格
                  </button>
                </div>

                {editVariantRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-slate-900 p-1.5 rounded-xl border border-slate-800">
                    <input
                      type="text"
                      placeholder="規格（例：5入）"
                      value={row.name}
                      onChange={(e) => updateVariantRow(idx, 'name', e.target.value, true)}
                      className="col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                    />
                    <input
                      type="number"
                      placeholder="售價"
                      value={row.price}
                      onChange={(e) => updateVariantRow(idx, 'price', e.target.value, true)}
                      className="col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono"
                    />
                    <input
                      type="number"
                      placeholder="成本"
                      value={row.cost}
                      onChange={(e) => updateVariantRow(idx, 'cost', e.target.value, true)}
                      className="col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-300 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => removeVariantRow(idx, true)}
                      className="col-span-1 text-slate-500 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">商品詳細說明 (選填)</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 resize-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300">商品照片管理 (可新增多張)</label>
                
                <div className="flex flex-col sm:flex-row gap-2 items-center">
                  <label className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border border-slate-700">
                    <Upload className="w-4 h-4 text-emerald-400" />
                    <span>從相簿選擇圖片</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, true)}
                      className="hidden"
                    />
                  </label>

                  <div className="flex-1 w-full flex gap-2">
                    <input
                      type="url"
                      placeholder="貼上圖片網址 https://..."
                      value={editNewUrlInput}
                      onChange={(e) => setEditNewUrlInput(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddImageUrl(true)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      + 新增
                    </button>
                  </div>
                </div>

                {editImageUrls.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {editImageUrls.map((url, index) => (
                      <div key={index} className="relative group bg-slate-950 border border-slate-800 rounded-xl overflow-hidden h-20">
                        <img src={url} alt={`預覽 ${index}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(index, true)}
                          className="absolute top-1 right-1 bg-rose-600 hover:bg-rose-500 text-white p-1 rounded-full shadow transition cursor-pointer"
                          title="刪除此張照片"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] px-1.5 rounded">
                          #{index + 1} {index === 0 ? '(主圖)' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={updatingDraft}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer shadow-md"
              >
                {updatingDraft ? '儲存中...' : '儲存修改'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}