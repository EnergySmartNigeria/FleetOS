import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { getCardDetails, activateCardApi, registerCardApi, requestCardApi, getUnassignedCardsApi, getCardBalance, assignCardApi, unassignCardApi, blockCardApi, unblockCardApi, type CardRegistrationRequest, type CardRequestData } from '@/services/cardService';

export interface FuelCard {
  id: string;
  cardReference?: string;
  cardNumber: string; // Masked for display
  cardType: 'physical' | 'virtual';
  status: 'active' | 'inactive' | 'blocked' | 'expired' | 'pending';
  vehicleId?: string;
  vehiclePlateNumber?: string;
  driverId?: string;
  driverName?: string;
  onafriqAccountId?: string;
  balance: number;
  dailyLimit: number;
  monthlyLimit: number;
  usedToday: number;
  usedThisMonth: number;
  expiryDate: Date | string | undefined;
  issueDate: Date | string | undefined;
  lastUsed?: Date | string | undefined;
  activatedAt?: string | undefined;
  userId?: string | undefined;
  contractId?: string | undefined;
  metadata?: any;
  printDetails?: { plateNumber?: string;[key: string]: any } | undefined;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface CardsState {
  cards: FuelCard[];
  unassignedCards: FuelCard[];
  selectedCard: FuelCard | null;
  isLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    search: string;
    status: string;
    cardType: string;
    vehicleId: string;
  };
  stats: {
    totalCards: number;
    activeCards: number;
    blockedCards: number;
    totalBalance: number;
  };
  cardBalance: number | null;
  cardBalanceCurrency: string | null;
  isCardBalanceLoading: boolean;
}

const initialState: CardsState = {
  cards: [],
  unassignedCards: [],
  selectedCard: null,
  isLoading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  filters: {
    search: '',
    status: '',
    cardType: '',
    vehicleId: '',
  },
  stats: {
    totalCards: 0,
    activeCards: 0,
    blockedCards: 0,
    totalBalance: 0,
  },
  cardBalance: null,
  cardBalanceCurrency: null,
  isCardBalanceLoading: false,
};

// Async thunks
export const fetchCardDetails = createAsyncThunk(
  'cards/fetchCardDetails',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getCardDetails();

      // Map CardDetailsResponse to FuelCard structure if needed
      // For now, we'll keep it simple and assume the UI can handle the differences
      const card: FuelCard = {
        id: data.id || '',
        cardReference: data.cardReference || 'ESN-REF-PENDING',
        cardNumber: data.maskedCardNumber || '****-****-****-****',
        cardType: 'physical',
        status: (data.status as any) || 'pending',
        balance: 0,
        dailyLimit: 0,
        monthlyLimit: 0,
        usedToday: 0,
        usedThisMonth: 0,
        expiryDate: '',
        issueDate: '',
        activatedAt: data.activatedAt || '',
        userId: data.userId || '',
        metadata: data.metadata || {},
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString(),
      };

      return card;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch card details');
    }
  }
);
export const activateUserCard = createAsyncThunk(
  'cards/activateUserCard',
  async (vehicleId: string, { rejectWithValue }) => {
    try {
      const data = await activateCardApi(vehicleId);
      const card: FuelCard = {
        id: data.id || '',
        cardReference: data.cardReference || 'ESN-REF-PENDING',
        cardNumber: data.maskedCardNumber || '****-****-****-****',
        cardType: 'physical',
        status: (data.status as any) || 'active',
        balance: 0,
        dailyLimit: 0,
        monthlyLimit: 0,
        usedToday: 0,
        usedThisMonth: 0,
        expiryDate: '',
        issueDate: '',
        activatedAt: data.activatedAt || '',
        userId: data.userId || '',
        metadata: data.metadata || {},
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString(),
      };
      return card;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to activate card');
    }
  }
);

export const registerUserCard = createAsyncThunk(
  'cards/registerUserCard',
  async (registrationData: CardRegistrationRequest, { rejectWithValue }) => {
    try {
      const data = await registerCardApi(registrationData);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Card registration failed');
    }
  }
);

export const requestNewCard = createAsyncThunk(
  'cards/requestNewCard',
  async (requestData: CardRequestData, { rejectWithValue }) => {
    try {
      const data = await requestCardApi(requestData);

      // Map CardRequestResponse to FuelCard structure
      const card: FuelCard = {
        id: data.id || '',
        cardReference: data.cardReference || 'ESN-REF-REQUESTED',
        cardNumber: data.maskedCardNumber || '****-****-****-****',
        cardType: 'physical',
        status: (data.status as any) || 'pending',
        balance: 0,
        dailyLimit: 0,
        monthlyLimit: 0,
        usedToday: 0,
        usedThisMonth: 0,
        expiryDate: '',
        issueDate: '',
        activatedAt: data.activatedAt || '',
        userId: '',
        metadata: data.metadata || {},
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString(),
      };

      return card;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Card request failed');
    }
  }
);

export const fetchUnassignedCards = createAsyncThunk(
  'cards/fetchUnassignedCards',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getUnassignedCardsApi();
      const cards: FuelCard[] = data.map(item => ({
        id: item.id || '',
        cardReference: item.cardReference || 'ESN-REF-UNASSIGNED',
        cardNumber: item.maskedCardNumber || '****-****-****-****',
        cardType: 'physical',
        status: (item.status as any) || 'inactive',
        balance: 0,
        dailyLimit: 0,
        monthlyLimit: 0,
        usedToday: 0,
        usedThisMonth: 0,
        expiryDate: '',
        issueDate: '',
        activatedAt: item.activatedAt || '',
        userId: '',
        metadata: item.metadata || {},
        printDetails: (item.printDetails as any) || {},
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || new Date().toISOString(),
      }));
      return cards;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch unassigned cards');
    }
  }
);

export const fetchCardBalance = createAsyncThunk(
  'cards/fetchCardBalance',
  async (accountId: string, { rejectWithValue }) => {
    try {
      console.log('DEBUG: fetchCardBalance called with accountId:', accountId);
      const data = await getCardBalance(accountId);
      console.log('DEBUG: fetchCardBalance response:', data);
      return data;
    } catch (error) {
      console.error('DEBUG: fetchCardBalance error for accountId:', accountId, error);
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch card balance');
    }
  }
);

export const fetchCards = createAsyncThunk(
  'cards/fetchCards',
  async (params: { page?: number; limit?: number; search?: string; status?: string }, { rejectWithValue }) => {
    try {
      const { getCompanyCards } = await import('@/services/cardService');
      const rawCards = await getCompanyCards();

      // Map OnafriqCard API response to FuelCard shape
      const allCards = rawCards.map((c: any) => ({
        id: c.id,
        cardReference: c.cardReference,
        cardNumber: c.maskedCardNumber || ('****-****-****-' + (c.cardReference?.slice(-4) || '0000')),
        cardType: 'physical' as const,
        status: (c.status?.toLowerCase() ?? 'pending') as FuelCard['status'],
        vehicleId: c.vehicleId ?? null,
        vehiclePlateNumber: c.vehicle?.plateNumber ?? c.printDetails?.plateNumber ?? null,
        onafriqAccountId: c.onafriqAccountId,
        balance: c.metadata?.balance ?? 0,
        dailyLimit: 0,
        monthlyLimit: 0,
        usedToday: Number(c.usedToday ?? c.metadata?.usedToday ?? 0),
        usedThisMonth: 0,
        userId: c.userId,
        contractId: c.metadata?.contractId ?? null,
        activatedAt: c.activatedAt,
        createdAt: c.createdAt || new Date().toISOString(),
        updatedAt: c.updatedAt || new Date().toISOString(),
        metadata: c.metadata || {},
      })) as FuelCard[];


      // Apply search/status filters if provided
      const filteredCards = allCards.filter(c => {
        const matchesSearch = !params.search ||
          c.cardReference?.toLowerCase().includes(params.search.toLowerCase()) ||
          c.cardNumber?.toLowerCase().includes(params.search.toLowerCase()) ||
          c.vehiclePlateNumber?.toLowerCase().includes(params.search.toLowerCase());
        const matchesStatus = !params.status || c.status === params.status;
        return matchesSearch && matchesStatus;
      });

      // No local pagination — the backend returns all cards for the company in one call
      return {
        cards: filteredCards,
        pagination: {
          page: 1,
          limit: filteredCards.length,
          total: filteredCards.length,
          totalPages: 1,
        },
        stats: {
          totalCards: allCards.length,
          activeCards: allCards.filter(c => c.status === 'active' || !!c.activatedAt).length,
          blockedCards: allCards.filter(c => c.status === 'blocked').length,
          totalBalance: allCards.reduce((sum, c) => sum + (c.balance || 0), 0),
        },
      };

    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch cards');
    }
  }
);

export const createCard = createAsyncThunk(
  'cards/createCard',
  async (cardData: Omit<FuelCard, 'id' | 'createdAt' | 'updatedAt'>, { rejectWithValue }) => {
    try {
      // Still mock in terms of persistence since createCardApi doesn't exist,
      // but we remove the timeout as requested
      const newCard: FuelCard = {
        ...cardData,
        id: Date.now().toString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      return newCard;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to create card');
    }
  }
);

export const updateCard = createAsyncThunk(
  'cards/updateCard',
  async ({ id, data }: { id: string; data: Partial<FuelCard> }, { rejectWithValue }) => {
    try {
      return { id, data: { ...data, updatedAt: new Date().toISOString() } };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to update card');
    }
  }
);

export const blockCard = createAsyncThunk(
  'cards/blockCard',
  async (id: string, { rejectWithValue }) => {
    try {
      return { id, status: 'blocked' as const };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to block card');
    }
  }
);

export const activateCard = createAsyncThunk(
  'cards/activateCard',
  async (id: string, { rejectWithValue }) => {
    try {
      return { id, status: 'active' as const };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to activate card');
    }
  }
);

export const assignCardToVehicle = createAsyncThunk(
  'cards/assignCardToVehicle',
  async ({ cardId, vehicleId }: { cardId: string; vehicleId: string }, { rejectWithValue }) => {
    try {
      const data = await assignCardApi(cardId, vehicleId);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to assign card to vehicle');
    }
  }
);

export const unassignCardFromVehicle = createAsyncThunk(
  'cards/unassignCardFromVehicle',
  async (cardId: string, { rejectWithValue }) => {
    try {
      const data = await unassignCardApi(cardId);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to unassign card');
    }
  }
);

export const blockFuelCard = createAsyncThunk(
  'cards/blockFuelCard',
  async (cardId: string, { rejectWithValue }) => {
    try {
      const data = await blockCardApi(cardId);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to block card');
    }
  }
);

export const unblockFuelCard = createAsyncThunk(
  'cards/unblockFuelCard',
  async (cardId: string, { rejectWithValue }) => {
    try {
      const data = await unblockCardApi(cardId);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to unblock card');
    }
  }
);

const cardsSlice = createSlice({
  name: 'cards',
  initialState,
  reducers: {
    setSelectedCard: (state, action: PayloadAction<FuelCard | null>) => {
      state.selectedCard = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<CardsState['filters']>>) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = initialState.filters;
    },
    clearError: (state) => {
      state.error = null;
    },
    clearCardBalance: (state) => {
      state.cardBalance = null;
      state.cardBalanceCurrency = null;
    },
  },
  extraReducers: (builder) => {
    // Fetch cards
    builder
      .addCase(fetchCards.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchCards.fulfilled, (state, action) => {
        state.isLoading = false;
        state.cards = action.payload.cards;
        state.pagination = action.payload.pagination;
        state.stats = action.payload.stats;
      })
      .addCase(fetchCards.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch card balance by accountId
    builder
      .addCase(fetchCardBalance.pending, (state) => {
        state.isCardBalanceLoading = true;
      })
      .addCase(fetchCardBalance.fulfilled, (state, action) => {
        state.isCardBalanceLoading = false;
        state.cardBalance = action.payload.balance;
        state.cardBalanceCurrency = action.payload.currencyCode;
      })
      .addCase(fetchCardBalance.rejected, (state) => {
        state.isCardBalanceLoading = false;
      });

    // Fetch single card details
    builder
      .addCase(fetchCardDetails.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchCardDetails.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedCard = action.payload;
        // If it's the only card, maybe add it to the list too
        if (state.cards.length === 0) {
          state.cards = [action.payload];
        }
      })
      .addCase(fetchCardDetails.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Activate user card
    builder
      .addCase(activateUserCard.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(activateUserCard.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedCard = action.payload;
        // Update the card in the list if it exists
        const index = state.cards.findIndex(c => c.id === action.payload.id);
        if (index !== -1) {
          state.cards[index] = action.payload;
        } else if (state.cards.length === 0) {
          state.cards = [action.payload];
        }
      })
      .addCase(activateUserCard.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Register user card
    builder
      .addCase(registerUserCard.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerUserCard.fulfilled, (state) => {
        state.isLoading = false;
      })
      .addCase(registerUserCard.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Request new card
    builder
      .addCase(requestNewCard.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(requestNewCard.fulfilled, (state, action) => {
        state.isLoading = false;
        state.cards.unshift(action.payload);
        state.stats.totalCards += 1;
      })
      .addCase(requestNewCard.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch unassigned cards
    builder
      .addCase(fetchUnassignedCards.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchUnassignedCards.fulfilled, (state, action) => {
        state.isLoading = false;
        state.unassignedCards = action.payload;
      })
      .addCase(fetchUnassignedCards.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Create card
    builder
      .addCase(createCard.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(createCard.fulfilled, (state, action) => {
        state.isLoading = false;
        state.cards.unshift(action.payload);
        state.pagination.total += 1;
        state.stats.totalCards += 1;
        if (action.payload.status === 'active') state.stats.activeCards += 1;
      })
      .addCase(createCard.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Update card
    builder
      .addCase(updateCard.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateCard.fulfilled, (state, action) => {
        state.isLoading = false;
        const index = state.cards.findIndex((c) => c.id === action.payload.id);
        if (index !== -1) {
          state.cards[index] = { ...state.cards[index], ...action.payload.data };
        }
      })
      .addCase(updateCard.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Block card
    builder.addCase(blockCard.fulfilled, (state, action) => {
      const index = state.cards.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        if (state.cards[index].status === 'active') state.stats.activeCards -= 1;
        state.cards[index].status = action.payload.status;
        state.stats.blockedCards += 1;
      }
    });

    // Activate card
    builder.addCase(activateCard.fulfilled, (state, action) => {
      const index = state.cards.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        if (state.cards[index].status === 'blocked') state.stats.blockedCards -= 1;
        state.cards[index].status = action.payload.status;
        state.stats.activeCards += 1;
      }
    });

    // Assign card to vehicle
    builder
      .addCase(assignCardToVehicle.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(assignCardToVehicle.fulfilled, (state, action) => {
        state.isLoading = false;
        const cardId = action.meta.arg.cardId;
        const vehicleId = action.meta.arg.vehicleId;
        
        // Remove from unassigned
        state.unassignedCards = state.unassignedCards.filter(c => c.id !== cardId);
        // Map and add to assigned cards if not already there
        const mappedCard: FuelCard = {
          id: cardId,
          cardReference: action.payload.cardReference || cardId,
          cardNumber: action.payload.maskedCardNumber || '****',
          cardType: 'physical',
          status: 'active',
          vehicleId: vehicleId,
          balance: 0,
          dailyLimit: 0,
          monthlyLimit: 0,
          usedToday: 0,
          usedThisMonth: 0,
          expiryDate: undefined,
          issueDate: undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        state.cards.unshift(mappedCard);
        state.stats.activeCards += 1;
      })
      .addCase(assignCardToVehicle.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Block Fuel Card (Service-based)
    builder.addCase(blockFuelCard.fulfilled, (state, action) => {
      const index = state.cards.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        if (state.cards[index].status === 'active') state.stats.activeCards -= 1;
        state.cards[index].status = 'blocked';
        state.stats.blockedCards += 1;
      }
    });

    // Unblock Fuel Card (Service-based)
    builder.addCase(unblockFuelCard.fulfilled, (state, action) => {
      const index = state.cards.findIndex((c) => c.id === action.payload.id);
      if (index !== -1) {
        state.cards[index].status = 'active';
        state.stats.blockedCards -= 1;
        state.stats.activeCards += 1;
      }
    });
  },
});

export const { setSelectedCard, setFilters, clearFilters, clearError, clearCardBalance } = cardsSlice.actions;
export default cardsSlice.reducer;
