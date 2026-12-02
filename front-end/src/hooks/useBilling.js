import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getBillingMe, getBillingPlans, getEarnings, listMyLedger, startDuesCheckout, startSubscriptionCheckout, switchToCommission,
} from '../api/billingApi.js';
import { getToken } from '../api/client.js';

export const billingKeys = {
  all: ['billing'],
  plans: ['billing', 'plans'],
  me: ['billing', 'me'],
  earnings: (params) => ['billing', 'earnings', params],
  ledger: (params) => ['billing', 'ledger', params],
};

export function useBillingPlans() {
  return useQuery({ queryKey: billingKeys.plans, queryFn: ({ signal }) => getBillingPlans(signal), staleTime: 10 * 60 * 1000, retry: 1 });
}

export function useBillingMe() {
  return useQuery({ queryKey: billingKeys.me, queryFn: ({ signal }) => getBillingMe(signal), enabled: Boolean(getToken()), staleTime: 15 * 1000 });
}

export function useEarnings(params) {
  return useQuery({ queryKey: billingKeys.earnings(params), queryFn: ({ signal }) => getEarnings(params, signal), enabled: Boolean(getToken()), placeholderData: keepPreviousData });
}

export function useMyLedger(params) {
  return useQuery({ queryKey: billingKeys.ledger(params), queryFn: ({ signal }) => listMyLedger(params, signal), enabled: Boolean(getToken()), placeholderData: keepPreviousData });
}

export function useBillingActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: billingKeys.all });
  return {
    subscribe: useMutation({ mutationFn: startSubscriptionCheckout }),
    payDues: useMutation({ mutationFn: startDuesCheckout }),
    toCommission: useMutation({ mutationFn: switchToCommission, onSuccess: refresh }),
  };
}
