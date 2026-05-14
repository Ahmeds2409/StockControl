import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function useInventory() {
  const [products, setProducts] = useState([])
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState(null)

  const fetchProducts = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('products')
      .select('*, categories(name_en, name_ar)')
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setProducts(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchProducts() }, [fetchProducts])

  async function addProduct(product) {
    const { error } = await supabase.from('products').insert([product])
    if (!error) fetchProducts()
    return { error }
  }

  async function updateProduct(id, updates) {
    const { error } = await supabase
      .from('products').update(updates).eq('id', id)
    if (!error) fetchProducts()
    return { error }
  }

  async function deleteProduct(id) {
    const { error } = await supabase
      .from('products').delete().eq('id', id)
    if (!error) fetchProducts()
    return { error }
  }

  const lowStockProducts = products.filter(
    p => p.quantity <= (p.low_stock_threshold ?? 5)
  )

  return {
    products, loading, error, lowStockProducts,
    addProduct, updateProduct, deleteProduct,
    refetch: fetchProducts,
  }
}
