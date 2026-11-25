import apiClient from './api';
import { Position } from '../types';

export interface CreatePositionPayload {
  name: string;
}

export interface UpdatePositionPayload {
  name: string;
  is_active: boolean;
}

export const positionService = {
  getPositions: async (): Promise<Position[]> => {
    const response = await apiClient.get<Position[]>('/positions');
    return response.data;
  },

  getPositionById: async (id: string): Promise<Position> => {
    const response = await apiClient.get<Position>(`/positions/${id}`);
    return response.data;
  },

  createPosition: async (payload: CreatePositionPayload): Promise<Position> => {
    const response = await apiClient.post<Position>('/positions', payload);
    return response.data;
  },

  updatePosition: async (id: string, payload: UpdatePositionPayload): Promise<Position> => {
    const response = await apiClient.put<Position>(`/positions/${id}`, payload);
    return response.data;
  },

  deletePosition: async (id: string): Promise<void> => {
    await apiClient.delete(`/positions/${id}`);
  },

  addStaff: async (positionId: string, userId: string): Promise<void> => {
    await apiClient.post(`/positions/${positionId}/staff`, { user_id: userId });
  },

  removeStaff: async (positionId: string, userId: string): Promise<void> => {
    await apiClient.delete(`/positions/${positionId}/staff/${userId}`);
  },
};
