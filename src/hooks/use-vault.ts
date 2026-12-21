import { useCallback, useEffect, useState } from "react"

import {
  createVaultItem,
  deleteVaultItem,
  listVaultItems,
  updateVaultItem,
  type VaultDraft,
  type VaultItem,
} from "@/lib/vault"

export function useVault() {
  const [items, setItems] = useState<VaultItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setItems(await listVaultItems())
      setError(null)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const save = useCallback(
    async (id: number | null, draft: VaultDraft) => {
      if (id === null) await createVaultItem(draft)
      else await updateVaultItem(id, draft)
      await reload()
    },
    [reload],
  )

  const remove = useCallback(
    async (id: number) => {
      setItems((current) => current.filter((item) => item.id !== id))
      try {
        await deleteVaultItem(id)
      } catch (e) {
        setError(String(e))
        await reload()
      }
    },
    [reload],
  )

  return { items, loading, error, save, remove }
}
