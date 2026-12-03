import { useCallback, useEffect, useState } from 'react'
import { extractErrorMessage } from '../services/api.js'

export function useAsyncResource(fetcher, requestKey, options = {}) {
  const {
    fallbackError = 'Unable to load data.',
    enabled = true,
    onSuccess,
  } = options

  const [refreshTick, setRefreshTick] = useState(0)
  const activeKey = enabled ? `${requestKey}::${refreshTick}` : ''
  const [state, setState] = useState({
    settledKey: '',
    data: null,
    error: '',
  })

  useEffect(() => {
    if (!enabled) return undefined

    const controller = new AbortController()
    let active = true

    Promise.resolve()
      .then(() => fetcher(controller.signal))
      .then((result) => {
        if (!active || controller.signal.aborted) return
        setState({ settledKey: activeKey, data: result, error: '' })
        onSuccess?.(result)
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        const msg = extractErrorMessage(err, fallbackError)
        setState((prev) => ({ settledKey: activeKey, data: prev.data, error: msg }))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeKey, enabled, fallbackError, fetcher, onSuccess])

  const refetch = useCallback(() => {
    setRefreshTick((tick) => tick + 1)
  }, [])

  const setData = useCallback((updater) => {
    setState((prev) => ({
      ...prev,
      data: typeof updater === 'function' ? updater(prev.data) : updater,
    }))
  }, [])

  return {
    data: state.data,
    loading: enabled && state.settledKey !== activeKey,
    error: state.settledKey === activeKey ? state.error : '',
    refetch,
    setData,
  }
}
