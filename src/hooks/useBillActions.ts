import { useWriteContract, useWaitForTransactionReceipt, useAccount, useSwitchChain, useReadContract, usePublicClient } from 'wagmi'
import { parseUnits, erc20Abi, maxUint256 } from 'viem'
import { useState } from 'react'
import {
  GOODBURN_ABI, getGoodBurnAddress, USDC_ADDRESS_BY_CHAIN,
  USDC_DECIMALS, ARC_TESTNET_ID, ARC_MAINNET_ID, isArcChain,
} from '../contract'

/** Returns the Base chain ID the wallet is on, defaulting to Base Mainnet. */
function useArcChainId() {
  const { chainId } = useAccount()
  return isArcChain(chainId) ? chainId : ARC_MAINNET_ID
}

export function usePayBill(targetContractAddress?: `0x${string}`) {
  const { chainId, address } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const arcChainId = useArcChainId()
  const contractAddress = targetContractAddress ?? getGoodBurnAddress(arcChainId)
  const usdcAddress = USDC_ADDRESS_BY_CHAIN[arcChainId]
  const publicClient = usePublicClient({ chainId: arcChainId })

  // Read current allowance — used to skip the approve step when pre-approved
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: usdcAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, contractAddress] : undefined,
    chainId: arcChainId,
    query: { enabled: !!address },
  })

  // Separate hooks so approve hash doesn't overwrite pay hash
  const approve = useWriteContract()
  const pay     = useWriteContract()
  const [isApprovalConfirming, setIsApprovalConfirming] = useState(false)
  const { isLoading: isPaymentConfirming, data: payReceipt } = useWaitForTransactionReceipt({ hash: pay.data, pollingInterval: 500 })
  const isConfirming = isApprovalConfirming || isPaymentConfirming
  const isSuccess = payReceipt?.status === 'success'

  const wrongChain  = !isArcChain(chainId)
  const isPending   = approve.isPending || pay.isPending
  const isApproved  = allowance !== undefined && allowance >= maxUint256 / 2n

  async function approveIfNeeded(amountRaw: bigint) {
    if (allowance && allowance >= amountRaw) return
    if (!publicClient) throw new Error('Base RPC is unavailable')
    const approvalHash = await approve.writeContractAsync({
      chainId: arcChainId,
      address: usdcAddress,
      abi: erc20Abi,
      functionName: 'approve',
      args: [contractAddress, amountRaw],
    })
    setIsApprovalConfirming(true)
    try {
      const approvalReceipt = await publicClient.waitForTransactionReceipt({ hash: approvalHash, pollingInterval: 500 })
      if (approvalReceipt.status !== 'success') throw new Error('USDC approval transaction failed')
    } finally {
      setIsApprovalConfirming(false)
    }
  }

  async function payBill(billId: bigint, amountUSDC: string, txNote: string) {
    if (wrongChain) {
      await switchChainAsync({ chainId: ARC_TESTNET_ID })
    }
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    // Only approve if current allowance is insufficient
    await approveIfNeeded(amountRaw)
    await pay.writeContractAsync({
      chainId: arcChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'payBill',
      args: [billId, txNote],
    })
  }

  async function contribute(billId: bigint, amountUSDC: string, txNote: string) {
    if (wrongChain) {
      await switchChainAsync({ chainId: ARC_TESTNET_ID })
    }
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    await approveIfNeeded(amountRaw)
    await pay.writeContractAsync({
      chainId: arcChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'contribute',
      args: [billId, amountRaw, txNote],
    })
  }

  async function payBatch(
    items: { billId: bigint; remainingRaw: bigint }[],
    txNote: string,
    onProgress?: (completed: number, total: number) => void,
  ) {
    if (items.length === 0) return
    if (wrongChain) {
      await switchChainAsync({ chainId: ARC_TESTNET_ID })
    }
    const totalRaw = items.reduce((sum, item) => sum + item.remainingRaw, 0n)
    await approveIfNeeded(totalRaw)
    await pay.writeContractAsync({
      chainId: arcChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'payBatch',
      args: [items.map(i => i.billId), txNote],
    })
    onProgress?.(items.length, items.length)
  }

  async function payBatchFromVault(
    items: { billId: bigint; remainingRaw: bigint }[],
    txNote: string,
    onProgress?: (completed: number, total: number) => void,
  ) {
    if (items.length === 0) return
    if (wrongChain) {
      await switchChainAsync({ chainId: ARC_TESTNET_ID })
    }
    await pay.writeContractAsync({
      chainId: arcChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'payBatchFromVault',
      args: [items.map(i => i.billId), txNote],
    })
    onProgress?.(items.length, items.length)
  }

  function reset() {
    approve.reset()
    pay.reset()
    void refetchAllowance()
  }

  return {
    payBill, contribute, payBatch, payBatchFromVault, isPending, isConfirming, isSuccess, isApproved,
    hash: pay.data, error: payReceipt?.status === 'reverted' ? new Error('Payment transaction reverted') : pay.error ?? approve.error, reset, wrongChain,
    allowance,
  }
}

export function useDonorVault() {
  const { chainId, address } = useAccount()
  const arcChainId = useArcChainId()
  const contractAddress = getGoodBurnAddress(arcChainId)
  const usdcAddress = USDC_ADDRESS_BY_CHAIN[arcChainId]

  const { data: vaultRaw, refetch: refetchVault } = useReadContract({
    address: contractAddress,
    abi: GOODBURN_ABI,
    functionName: 'donorBalance',
    args: address ? [address] : undefined,
    chainId: arcChainId,
    query: { enabled: !!address },
  })

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: usdcAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, contractAddress] : undefined,
    chainId: arcChainId,
    query: { enabled: !!address },
  })

  const write = useWriteContract()
  const wrongChain = !isArcChain(chainId)

  async function deposit(amountUSDC: string) {
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    if (!allowance || allowance < amountRaw) {
      await write.writeContractAsync({
        chainId: arcChainId,
        address: usdcAddress,
        abi: erc20Abi,
        functionName: 'approve',
        args: [contractAddress, amountRaw],
      })
    }
    await write.writeContractAsync({
      chainId: arcChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'deposit',
      args: [amountRaw],
    })
    void refetchVault()
    void refetchAllowance()
  }

  async function withdraw(amountUSDC: string) {
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    await write.writeContractAsync({
      chainId: arcChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'withdraw',
      args: [amountRaw],
    })
    void refetchVault()
  }

  return {
    vaultRaw: (vaultRaw as bigint | undefined) ?? 0n,
    deposit,
    withdraw,
    refetchVault,
    isPending: write.isPending,
    error: write.error,
    wrongChain,
  }
}

export function useCreateBill() {
  const { chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, isPending, data: hash, error, reset } = useWriteContract()
  const { isLoading: isConfirming, data: createReceipt } = useWaitForTransactionReceipt({ hash, pollingInterval: 500 })
  const isSuccess = createReceipt?.status === 'success'

  const wrongChain = !isArcChain(chainId)

  async function createBill(
    amountUSDC: string,
    metadataURI: string,
    deadlineTs: number,
    payoutAddress: `0x${string}` = '0x0000000000000000000000000000000000000000',
    isExternalLink = false,
  ) {
    const targetChainId = wrongChain ? ARC_TESTNET_ID : (chainId as number)
    if (wrongChain) {
      await switchChainAsync({ chainId: ARC_TESTNET_ID })
    }
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    return await writeContractAsync({
      chainId: targetChainId,
      address: getGoodBurnAddress(targetChainId),
      abi: GOODBURN_ABI,
      functionName: 'createBill',
      args: isExternalLink
        ? [amountRaw, metadataURI, BigInt(deadlineTs), payoutAddress, true]
        : [amountRaw, metadataURI, BigInt(deadlineTs), payoutAddress],
    })
  }

  return { createBill, isPending, isConfirming, isSuccess, hash, error: createReceipt?.status === 'reverted' ? new Error('Bill creation transaction reverted') : error, reset, wrongChain }
}

export function usePassBill() {
  const arcChainId      = useArcChainId()
  const contractAddress = getGoodBurnAddress(arcChainId)
  const { writeContractAsync } = useWriteContract()
  async function passBill(billId: bigint) {
    await writeContractAsync({ address: contractAddress, abi: GOODBURN_ABI, functionName: 'passBill', args: [billId] })
  }
  return { passBill }
}

export function useCancelBill() {
  const arcChainId      = useArcChainId()
  const contractAddress = getGoodBurnAddress(arcChainId)
  const { writeContractAsync, isPending, data: hash } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash, pollingInterval: 500 })
  async function cancelBill(billId: bigint) {
    await writeContractAsync({ address: contractAddress, abi: GOODBURN_ABI, functionName: 'cancelBill', args: [billId] })
  }
  return { cancelBill, isPending, isConfirming, isSuccess }
}

// Re-export for backward compat (ARC_MAINNET_ID used in other files)
export { ARC_MAINNET_ID }
