'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  TextField,
  Button,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  Divider,
  Stack,
  Avatar,
  Paper,
  Autocomplete,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Switch,
  FormControlLabel,
  CircularProgress,
  InputAdornment,
} from '@mui/material';
import {
  DataGrid,
  GridColDef,
  GridRenderCellParams,
  GridToolbar,
} from '@mui/x-data-grid';
import {
  Search,
  FilterList,
  Visibility,
  Edit,
  LocalShipping,
  CheckCircle,
  Cancel,
  Schedule,
  Payment,
  Receipt,
  Phone,
  LocationOn,
  Add,
  Delete,
  ShoppingCart,
  WhatsApp,
  Send,
  AddCircleOutline,
} from '@mui/icons-material';
import { adminQueries, getSupabaseClient } from '@/lib/supabase-browser';
import { Order } from '@/types';
import toast from 'react-hot-toast';

interface OrderStats {
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
}

interface Seller {
  id: string;
  phone_number: string;
  business_name: string;
  display_name: string;
  role: string;
  seller_type?: string;
}

interface Retailer {
  id: string;
  phone_number: string;
  business_details: any;
  role: string;
}

interface Product {
  id: string;
  name: string;
  price: number;
  stock_available: number;
  unit: string;
  category: string;
  brand: string;
}

interface OrderItem {
  product_id: string | null;
  product_name: string;
  quantity: number;
  price: number;
  is_custom: boolean;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<OrderStats>({
    totalOrders: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
    totalRevenue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  // Edit Order state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editItems, setEditItems] = useState<OrderItem[]>([]);
  const [editDeliveryAddress, setEditDeliveryAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editCustomItemDialog, setEditCustomItemDialog] = useState(false);
  const [editCustomItem, setEditCustomItem] = useState({ product_name: '', quantity: 1, price: 0 });

  // Assign Delivery Partner state
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assigningOrder, setAssigningOrder] = useState<Order | null>(null);
  const [deliveryPartners, setDeliveryPartners] = useState<any[]>([]);
  const [selectedPartner, setSelectedPartner] = useState<any | null>(null);
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [assigningPartner, setAssigningPartner] = useState(false);

  // Place Order state
  const [placeOrderOpen, setPlaceOrderOpen] = useState(false);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedSeller, setSelectedSeller] = useState<Seller | null>(null);
  const [selectedRetailer, setSelectedRetailer] = useState<Retailer | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [loadingSellers, setLoadingSellers] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [customItemDialog, setCustomItemDialog] = useState(false);
  const [customItem, setCustomItem] = useState({ product_name: '', quantity: 1, price: 0 });
  const [productSearch, setProductSearch] = useState('');

  useEffect(() => {
    loadOrders();
    loadStats();
  }, [page, pageSize, searchTerm, filterStatus]);

  // Auto-refresh: subscribe to real-time order changes
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel('orders-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          loadOrders();
          loadStats();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [page, pageSize, searchTerm, filterStatus]);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const result = await adminQueries.getOrders({
        page: page + 1,
        limit: pageSize,
        search: searchTerm,
        status: filterStatus === 'all' ? undefined : filterStatus,
      });
      if (result && result.orders) {
        setOrders(result.orders);
      } else {
        setOrders([]);
      }
    } catch (error) {
      console.error('Error loading orders:', error);
      toast.error(`Failed to load orders: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const analytics = await adminQueries.getAnalytics();
      if (analytics) {
        setStats({
          totalOrders: analytics.totalOrders || 0,
          pendingOrders: analytics.pendingOrders || 0,
          deliveredOrders: analytics.deliveredOrders || 0,
          cancelledOrders: analytics.cancelledOrders || 0,
          totalRevenue: analytics.totalRevenue || 0,
        });
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const handleOrderStatusUpdate = async (orderId: string, newStatus: string) => {
    try {
      await adminQueries.updateOrderStatus(orderId, newStatus);
      toast.success(`Order status updated to ${newStatus}`);
      loadOrders();
      loadStats();
    } catch (error: any) {
      console.error('Error updating order status:', error);
      toast.error(error.message || 'Failed to update order status');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!confirm('Are you sure you want to delete this order? This action cannot be undone.')) {
      return;
    }
    try {
      const response = await fetch(`/api/admin/orders?orderId=${orderId}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to delete order');
      toast.success('Order deleted successfully');
      loadOrders();
      loadStats();
    } catch (error: any) {
      console.error('Error deleting order:', error);
      toast.error(error.message || 'Failed to delete order');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'completed':
      case 'delivered':
        return 'success';
      case 'pending':
      case 'processing':
        return 'warning';
      case 'shipped':
      case 'in_transit':
        return 'info';
      case 'cancelled':
      case 'failed':
        return 'error';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'completed':
      case 'delivered':
        return <CheckCircle />;
      case 'pending':
      case 'processing':
        return <Schedule />;
      case 'shipped':
      case 'in_transit':
        return <LocalShipping />;
      case 'cancelled':
      case 'failed':
        return <Cancel />;
      default:
        return <Receipt />;
    }
  };

  // ===== Edit Order Functions =====

  const openEditOrder = (order: Order) => {
    setEditingOrder(order);
    const items: OrderItem[] = (order.items || []).map((item: any) => ({
      product_id: item.product_id || null,
      product_name: item.product_name || item.name || 'Product',
      quantity: item.quantity || 1,
      price: item.price || 0,
      is_custom: item.is_custom || false,
    }));
    setEditItems(items);
    setEditDeliveryAddress(
      typeof order.delivery_address === 'string'
        ? order.delivery_address
        : typeof order.delivery_address === 'object' && order.delivery_address
          ? JSON.stringify(order.delivery_address)
          : ''
    );
    setEditNotes(order.notes || '');
    setEditStatus(order.status || 'pending');
    setEditDialogOpen(true);
  };

  const closeEditOrder = () => {
    setEditDialogOpen(false);
    setEditingOrder(null);
    setEditItems([]);
    setEditDeliveryAddress('');
    setEditNotes('');
    setEditStatus('');
  };

  const editUpdateItemQuantity = (index: number, quantity: number) => {
    if (quantity <= 0) {
      setEditItems(editItems.filter((_, i) => i !== index));
      return;
    }
    setEditItems(editItems.map((item, i) => i === index ? { ...item, quantity } : item));
  };

  const editUpdateItemPrice = (index: number, price: number) => {
    setEditItems(editItems.map((item, i) => i === index ? { ...item, price } : item));
  };

  const editRemoveItem = (index: number) => {
    setEditItems(editItems.filter((_, i) => i !== index));
  };

  const addEditCustomItem = () => {
    if (!editCustomItem.product_name || editCustomItem.price <= 0 || editCustomItem.quantity <= 0) {
      toast.error('Please fill all fields for custom item');
      return;
    }
    setEditItems([...editItems, {
      product_id: null,
      product_name: editCustomItem.product_name,
      quantity: editCustomItem.quantity,
      price: editCustomItem.price,
      is_custom: true,
    }]);
    setEditCustomItem({ product_name: '', quantity: 1, price: 0 });
    setEditCustomItemDialog(false);
  };

  const editOrderTotal = editItems.reduce((sum, item) => sum + item.quantity * item.price, 0);

  const handleSaveEditOrder = async () => {
    if (!editingOrder) return;

    setEditSubmitting(true);
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: editingOrder.id,
          items: editItems,
          delivery_address: editDeliveryAddress,
          notes: editNotes,
          status: editStatus,
          total_amount: editOrderTotal,
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to update order');

      toast.success('Order updated successfully');
      closeEditOrder();
      loadOrders();
      loadStats();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update order');
    } finally {
      setEditSubmitting(false);
    }
  };

  // ===== Assign Delivery Partner Functions =====

  const openAssignDelivery = (order: Order) => {
    setAssigningOrder(order);
    setAssignDialogOpen(true);
    setSelectedPartner(null);
    loadDeliveryPartners();
  };

  const closeAssignDelivery = () => {
    setAssignDialogOpen(false);
    setAssigningOrder(null);
    setSelectedPartner(null);
    setDeliveryPartners([]);
  };

  const loadDeliveryPartners = async () => {
    try {
      setLoadingPartners(true);
      const response = await fetch('/api/admin/delivery-partners?action=list');
      if (!response.ok) throw new Error('Failed to fetch delivery partners');
      const result = await response.json();
      setDeliveryPartners(result.partners || []);
    } catch (err) {
      toast.error('Failed to load delivery partners');
      setDeliveryPartners([]);
    } finally {
      setLoadingPartners(false);
    }
  };

  const handleAssignDelivery = async () => {
    if (!assigningOrder || !selectedPartner) return;

    setAssigningPartner(true);
    try {
      const response = await fetch('/api/admin/orders/assign-delivery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: assigningOrder.id,
          delivery_partner_id: selectedPartner.id,
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to assign delivery partner');

      toast.success(`Delivery assigned to ${selectedPartner.full_name || selectedPartner.name}`);
      if (result.whatsapp?.sent) {
        toast.success('WhatsApp notification sent to delivery partner');
      } else if (result.whatsapp?.error) {
        toast.error(`WhatsApp failed: ${result.whatsapp.error}`);
      }

      closeAssignDelivery();
      loadOrders();
    } catch (err: any) {
      toast.error(err.message || 'Failed to assign delivery partner');
    } finally {
      setAssigningPartner(false);
    }
  };

  // ===== Place Order Functions =====

  const openPlaceOrder = async () => {
    setPlaceOrderOpen(true);
    loadSellers();
    loadRetailers();
  };

  const closePlaceOrder = () => {
    setPlaceOrderOpen(false);
    setSelectedSeller(null);
    setSelectedRetailer(null);
    setOrderItems([]);
    setDeliveryAddress('');
    setOrderNotes('');
    setProducts([]);
    setProductSearch('');
  };

  const loadSellers = async () => {
    try {
      setLoadingSellers(true);
      const response = await fetch('/api/admin/sellers');
      if (!response.ok) throw new Error('Failed to fetch sellers');
      const result = await response.json();
      const data = result.data || result;
      setSellers(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error('Failed to load sellers');
    } finally {
      setLoadingSellers(false);
    }
  };

  const loadRetailers = async () => {
    try {
      const response = await fetch('/api/admin/users?role=retailer');
      if (!response.ok) throw new Error('Failed to fetch retailers');
      const result = await response.json();
      const data = result.data || result;
      setRetailers(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error('Failed to load retailers');
    }
  };

  const loadProducts = async (sellerId: string) => {
    try {
      setLoadingProducts(true);
      const response = await fetch(`/api/admin/products?seller_id=${sellerId}&limit=500`);
      if (!response.ok) throw new Error('Failed to fetch products');
      const result = await response.json();
      const data = result.data || result.products || result;
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error('Failed to load products');
      setProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  };

  const handleSellerChange = (seller: Seller | null) => {
    setSelectedSeller(seller);
    setOrderItems([]);
    setProducts([]);
    if (seller) {
      loadProducts(seller.id);
    }
  };

  const handleRetailerChange = (retailer: Retailer | null) => {
    setSelectedRetailer(retailer);
    if (retailer) {
      const bd = typeof retailer.business_details === 'string'
        ? JSON.parse(retailer.business_details || '{}')
        : retailer.business_details || {};
      const address = bd.address || bd.shop_address || bd.delivery_address || '';
      if (address) {
        setDeliveryAddress(address);
      }
    }
  };

  const addProductToOrder = (product: Product) => {
    const existing = orderItems.find(item => item.product_id === product.id);
    if (existing) {
      setOrderItems(orderItems.map(item =>
        item.product_id === product.id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setOrderItems([...orderItems, {
        product_id: product.id,
        product_name: product.name,
        quantity: 1,
        price: product.price,
        is_custom: false,
      }]);
    }
  };

  const addCustomItemToOrder = () => {
    if (!customItem.product_name || customItem.price <= 0 || customItem.quantity <= 0) {
      toast.error('Please fill all fields for custom item');
      return;
    }
    setOrderItems([...orderItems, {
      product_id: null,
      product_name: customItem.product_name,
      quantity: customItem.quantity,
      price: customItem.price,
      is_custom: true,
    }]);
    setCustomItem({ product_name: '', quantity: 1, price: 0 });
    setCustomItemDialog(false);
    toast.success('Custom item added');
  };

  const updateItemQuantity = (index: number, quantity: number) => {
    if (quantity <= 0) {
      setOrderItems(orderItems.filter((_, i) => i !== index));
      return;
    }
    setOrderItems(orderItems.map((item, i) => i === index ? { ...item, quantity } : item));
  };

  const updateItemPrice = (index: number, price: number) => {
    setOrderItems(orderItems.map((item, i) => i === index ? { ...item, price } : item));
  };

  const removeItem = (index: number) => {
    setOrderItems(orderItems.filter((_, i) => i !== index));
  };

  const orderTotal = orderItems.reduce((sum, item) => sum + item.quantity * item.price, 0);

  const handleSubmitOrder = async () => {
    if (!selectedRetailer) {
      toast.error('Please select a retailer');
      return;
    }
    if (!selectedSeller) {
      toast.error('Please select a seller');
      return;
    }
    if (orderItems.length === 0) {
      toast.error('Please add at least one item');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/admin/orders/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retailer_id: selectedRetailer.id,
          seller_id: selectedSeller.id,
          items: orderItems,
          delivery_address: deliveryAddress,
          notes: orderNotes,
          send_whatsapp: sendWhatsApp,
        }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to create order');

      toast.success('Order created successfully!');
      if (result.whatsapp?.sent) {
        toast.success('WhatsApp notification sent to seller');
      } else if (result.whatsapp?.error) {
        toast.error(`WhatsApp failed: ${result.whatsapp.error}`);
      }

      closePlaceOrder();
      loadOrders();
      loadStats();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create order');
    } finally {
      setSubmitting(false);
    }
  };

  const getRetailerLabel = (retailer: Retailer) => {
    const bd = typeof retailer.business_details === 'string'
      ? JSON.parse(retailer.business_details || '{}')
      : retailer.business_details || {};
    const name = bd.shopName || bd.business_name || bd.ownerName || '';
    return name ? `${name} (${retailer.phone_number})` : retailer.phone_number || 'Unknown';
  };

  const getSellerLabel = (seller: Seller) => {
    const name = seller.display_name || seller.business_name || '';
    return name ? `${name} (${seller.phone_number})` : seller.phone_number || 'Unknown';
  };

  const filteredProducts = productSearch.trim()
    ? products.filter(p => {
        const search = productSearch.toLowerCase().trim();
        return (
          (p.name || '').toLowerCase().includes(search) ||
          (p.brand || '').toLowerCase().includes(search) ||
          (p.category || '').toLowerCase().includes(search) ||
          ((p as any).description || '').toLowerCase().includes(search)
        );
      })
    : products;

  // ===== DataGrid Columns =====

  const columns: GridColDef[] = [
    {
      field: 'id',
      headerName: 'Order ID',
      width: 120,
      minWidth: 100,
      flex: 0,
      hideable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Typography variant="body2" fontFamily="monospace" noWrap>
          #{params.value.slice(-8)}
        </Typography>
      ),
    },
    {
      field: 'retailer',
      headerName: 'Retailer',
      width: 200,
      minWidth: 180,
      flex: 0.6,
      hideable: true,
      valueGetter: (params: any) => {
        return params.row.retailer?.shopName ||
               params.row.retailer?.phone ||
               params.row.retailer_id ||
               'N/A';
      },
      renderCell: (params: GridRenderCellParams) => {
        const retailer = params.row.retailer;
        const displayName = retailer?.shopName ||
                           retailer?.phone ||
                           params.row.retailer_id?.slice(-8) ||
                           'N/A';
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.light' }}>
              {displayName[0]?.toUpperCase() || 'R'}
            </Avatar>
            <Box>
              <Typography variant="body2" fontWeight="medium" noWrap title={displayName}>
                {displayName}
              </Typography>
              {retailer?.phone && displayName !== retailer.phone && (
                <Typography variant="caption" color="text.secondary" noWrap>
                  {retailer.phone}
                </Typography>
              )}
            </Box>
          </Box>
        );
      },
    },
    {
      field: 'seller',
      headerName: 'Seller',
      width: 200,
      minWidth: 180,
      flex: 0.6,
      hideable: true,
      valueGetter: (params: any) => {
        const seller = params.row.seller;
        return seller?.business_name ||
               seller?.owner_name ||
               seller?.phone ||
               params.row.seller_id?.slice(-8) ||
               'N/A';
      },
      renderCell: (params: GridRenderCellParams) => {
        const seller = params.row.seller;
        const displayName = seller?.business_name ||
                           seller?.owner_name ||
                           seller?.phone ||
                           params.row.seller_id?.slice(-8) ||
                           'N/A';
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Avatar sx={{ width: 32, height: 32, bgcolor: 'secondary.main' }}>
              {displayName[0]?.toUpperCase() || 'S'}
            </Avatar>
            <Box>
              <Typography variant="body2" fontWeight="medium" noWrap title={displayName}>
                {displayName}
              </Typography>
              {seller?.phone && (
                <Typography variant="caption" color="text.secondary" noWrap>
                  {seller.phone}
                </Typography>
              )}
            </Box>
          </Box>
        );
      },
    },
    {
      field: 'total_amount',
      headerName: 'Amount',
      width: 120,
      minWidth: 100,
      flex: 0,
      renderCell: (params: GridRenderCellParams) => (
        <Typography variant="body2" fontWeight="medium">
          ₹{params.value?.toLocaleString() || '0'}
        </Typography>
      ),
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 140,
      minWidth: 120,
      flex: 0,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          icon={getStatusIcon(params.value)}
          label={params.value || 'pending'}
          color={getStatusColor(params.value)}
          size="small"
          variant="outlined"
        />
      ),
    },
    {
      field: 'created_at',
      headerName: 'Order Date',
      width: 120,
      minWidth: 100,
      flex: 0,
      hideable: true,
      renderCell: (params: GridRenderCellParams) => (
        <Typography variant="body2">
          {new Date(params.value).toLocaleDateString()}
        </Typography>
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 190,
      minWidth: 170,
      flex: 0,
      sortable: false,
      filterable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Box>
          <IconButton
            size="small"
            onClick={() => {
              setSelectedOrder(params.row);
              setDialogOpen(true);
            }}
          >
            <Visibility />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => openEditOrder(params.row)}
          >
            <Edit />
          </IconButton>
          <IconButton
            size="small"
            color="info"
            onClick={() => openAssignDelivery(params.row)}
            title="Assign Delivery Partner"
          >
            <LocalShipping />
          </IconButton>
          <IconButton
            size="small"
            color="error"
            onClick={() => handleDeleteOrder(params.row.id)}
          >
            <Delete />
          </IconButton>
        </Box>
      ),
    },
  ];

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">
          Order Management
        </Typography>
        <Button
          variant="contained"
          startIcon={<ShoppingCart />}
          onClick={openPlaceOrder}
          sx={{ fontWeight: 'bold' }}
        >
          Place Order
        </Button>
      </Box>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Total Orders
              </Typography>
              <Typography variant="h4">{stats.totalOrders}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Pending
              </Typography>
              <Typography variant="h4" color="warning.main">
                {stats.pendingOrders}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Delivered
              </Typography>
              <Typography variant="h4" color="success.main">
                {stats.deliveredOrders}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Cancelled
              </Typography>
              <Typography variant="h4" color="error.main">
                {stats.cancelledOrders}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Total Revenue
              </Typography>
              <Typography variant="h4" color="primary.main">
                ₹{(stats.totalRevenue || 0).toLocaleString('en-IN')}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth
                placeholder="Search orders..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} />,
                }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Status Filter</InputLabel>
                <Select
                  value={filterStatus}
                  label="Status Filter"
                  onChange={(e) => setFilterStatus(e.target.value)}
                >
                  <MenuItem value="all">All Orders</MenuItem>
                  <MenuItem value="pending">Pending</MenuItem>
                  <MenuItem value="processing">Processing</MenuItem>
                  <MenuItem value="shipped">Shipped</MenuItem>
                  <MenuItem value="delivered">Delivered</MenuItem>
                  <MenuItem value="cancelled">Cancelled</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <Button
                fullWidth
                variant="outlined"
                startIcon={<FilterList />}
                onClick={loadOrders}
              >
                Apply Filters
              </Button>
            </Grid>
            <Grid item xs={12} md={3}>
              <Button
                fullWidth
                variant="contained"
                startIcon={<Receipt />}
                onClick={() => {
                  toast('Export functionality coming soon');
                }}
              >
                Export Orders
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Orders Table */}
      <Card>
        <CardContent>
          <DataGrid
            rows={orders}
            columns={columns}
            loading={loading}
            pageSizeOptions={[10, 25, 50, 100]}
            paginationModel={{ page, pageSize }}
            onPaginationModelChange={(model) => {
              setPage(model.page);
              setPageSize(model.pageSize);
            }}
            disableRowSelectionOnClick
            slots={{ toolbar: GridToolbar }}
            slotProps={{
              toolbar: {
                showQuickFilter: true,
                quickFilterProps: { debounceMs: 500 },
              },
            }}
            initialState={{
              columns: {
                columnVisibilityModel: {
                  created_at: false,
                },
              },
            }}
            sx={{
              height: { xs: 400, sm: 500, md: 600 },
              '& .MuiDataGrid-main': {
                '& .MuiDataGrid-columnHeaders': {
                  borderBottom: 1,
                  borderColor: 'divider',
                },
                '& .MuiDataGrid-cell': {
                  borderBottom: 1,
                  borderColor: 'divider',
                },
              },
              '& .MuiDataGrid-toolbarContainer': {
                padding: { xs: 1, sm: 2 },
                '& .MuiButton-root': {
                  fontSize: { xs: '0.75rem', sm: '0.875rem' },
                },
              },
            }}
          />
        </CardContent>
      </Card>

      {/* Order Details Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Order Details
          {selectedOrder && (
            <Chip
              label={selectedOrder.status || 'pending'}
              color={getStatusColor(selectedOrder.status)}
              sx={{ ml: 2 }}
            />
          )}
        </DialogTitle>
        <DialogContent>
          {selectedOrder && (
            <Grid container spacing={3} sx={{ mt: 1 }}>
              <Grid item xs={12} md={6}>
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>
                    Order Information
                  </Typography>
                  <Stack spacing={1}>
                    <Box>
                      <Typography variant="subtitle2">Order ID</Typography>
                      <Typography variant="body2" fontFamily="monospace">
                        #{selectedOrder.id.slice(-8)}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2">Order Date</Typography>
                      <Typography variant="body2">
                        {new Date(selectedOrder.created_at).toLocaleString()}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2">Total Amount</Typography>
                      <Typography variant="h6" color="primary">
                        ₹{selectedOrder.total_amount?.toLocaleString() || '0'}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2">Payment Status</Typography>
                      <Chip label={'pending'} color={'warning'} size="small" />
                    </Box>
                  </Stack>
                </Paper>
              </Grid>

              <Grid item xs={12} md={6}>
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>
                    Retailer Information
                  </Typography>
                  <Stack spacing={1}>
                    <Box>
                      <Typography variant="subtitle2">Business Name</Typography>
                      <Typography variant="body2">
                        {selectedOrder.retailer?.shopName ||
                         selectedOrder.retailer?.phone ||
                         'N/A'}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2">Phone</Typography>
                      <Typography variant="body2">
                        <Phone sx={{ fontSize: 16, mr: 1 }} />
                        {selectedOrder.retailer?.phone || 'N/A'}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2">Delivery Address</Typography>
                      <Typography variant="body2">
                        <LocationOn sx={{ fontSize: 16, mr: 1 }} />
                        {typeof selectedOrder.delivery_address === 'string'
                          ? selectedOrder.delivery_address
                          : typeof selectedOrder.delivery_address === 'object' && selectedOrder.delivery_address
                            ? JSON.stringify(selectedOrder.delivery_address)
                            : 'N/A'}
                      </Typography>
                    </Box>
                  </Stack>
                </Paper>
              </Grid>

              <Grid item xs={12} md={6}>
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>
                    Seller Information
                  </Typography>
                  <Stack spacing={1}>
                    <Box>
                      <Typography variant="subtitle2">Business Name</Typography>
                      <Typography variant="body2">
                        {selectedOrder.seller?.business_name || selectedOrder.seller?.owner_name || 'N/A'}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2">Phone</Typography>
                      <Typography variant="body2">
                        <Phone sx={{ fontSize: 16, mr: 1 }} />
                        {selectedOrder.seller?.phone || 'N/A'}
                      </Typography>
                    </Box>
                  </Stack>
                </Paper>
              </Grid>

              <Grid item xs={12}>
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>
                    Order Items
                  </Typography>
                  {selectedOrder.items && selectedOrder.items.length > 0 ? (
                    <Stack spacing={1}>
                      {selectedOrder.items.map((item: any, index: number) => (
                        <Box
                          key={index}
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            p: 1,
                            border: '1px solid #e0e0e0',
                            borderRadius: 1,
                          }}
                        >
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {item.product_name || item.name || 'Product'}
                              {item.is_custom && (
                                <Chip label="Custom" size="small" color="warning" sx={{ ml: 1 }} />
                              )}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Qty: {item.quantity || 1} × ₹{item.price || 0}
                            </Typography>
                          </Box>
                          <Typography variant="body2" fontWeight="medium">
                            ₹{((item.quantity || 1) * (item.price || 0)).toLocaleString()}
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  ) : (
                    <Alert severity="info">No items found for this order</Alert>
                  )}
                </Paper>
              </Grid>

              <Grid item xs={12}>
                <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>
                    Update Order Status
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap">
                    {['pending', 'processing', 'shipped', 'delivered', 'cancelled'].map((status) => (
                      <Button
                        key={status}
                        variant={selectedOrder.status === status ? 'contained' : 'outlined'}
                        size="small"
                        onClick={() => handleOrderStatusUpdate(selectedOrder.id, status)}
                        disabled={selectedOrder.status === status}
                      >
                        {status.charAt(0).toUpperCase() + status.slice(1)}
                      </Button>
                    ))}
                  </Stack>
                </Paper>
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Place Order Dialog */}
      <Dialog
        open={placeOrderOpen}
        onClose={closePlaceOrder}
        maxWidth="lg"
        fullWidth
        PaperProps={{ sx: { height: '90vh' } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ShoppingCart color="primary" />
          Place Order on Behalf of Retailer
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={3}>
            {/* Left: Form + Products */}
            <Grid item xs={12} md={7}>
              <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                Select Retailer & Seller
              </Typography>

              <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12}>
                  <Autocomplete
                    options={retailers}
                    getOptionLabel={getRetailerLabel}
                    value={selectedRetailer}
                    onChange={(_, value) => handleRetailerChange(value)}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Select Retailer"
                        placeholder="Search by name or phone..."
                        required
                        size="small"
                      />
                    )}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                  />
                </Grid>

                <Grid item xs={12}>
                  <Autocomplete
                    options={sellers}
                    getOptionLabel={getSellerLabel}
                    value={selectedSeller}
                    onChange={(_, value) => handleSellerChange(value)}
                    loading={loadingSellers}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Select Seller"
                        placeholder="Search by business name or phone..."
                        required
                        size="small"
                      />
                    )}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                  />
                </Grid>

                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Delivery Address"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    multiline
                    rows={2}
                  />
                </Grid>

                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Notes (optional)"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                  />
                </Grid>
              </Grid>

              <Divider sx={{ mb: 2 }} />

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="subtitle1" fontWeight="bold">
                  Add Products
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddCircleOutline />}
                  onClick={() => setCustomItemDialog(true)}
                  color="warning"
                >
                  Add Custom Item
                </Button>
              </Box>

              {!selectedSeller ? (
                <Alert severity="warning" sx={{ mb: 2 }}>Select a seller first to see their products</Alert>
              ) : (
                <>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Search products by name, brand..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    sx={{ mb: 2 }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <Search />
                        </InputAdornment>
                      ),
                    }}
                  />

                  {loadingProducts ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                      <CircularProgress />
                    </Box>
                  ) : products.length === 0 ? (
                    <Alert severity="info">
                      No products in this seller&apos;s inventory. Use &quot;Add Custom Item&quot; to add products manually.
                    </Alert>
                  ) : filteredProducts.length === 0 ? (
                    <Alert severity="info">
                      No products match &quot;{productSearch}&quot;. Try a different search or use &quot;Add Custom Item&quot;.
                    </Alert>
                  ) : (
                    <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 300 }}>
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            <TableCell>Product</TableCell>
                            <TableCell>Price</TableCell>
                            <TableCell>Stock</TableCell>
                            <TableCell align="center">Add</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {filteredProducts.slice(0, 50).map((product) => (
                            <TableRow key={product.id} hover>
                              <TableCell>
                                <Typography variant="body2" fontWeight="medium">
                                  {product.name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {[product.brand, product.category].filter(Boolean).join(' • ')}
                                </Typography>
                              </TableCell>
                              <TableCell>₹{product.price}</TableCell>
                              <TableCell>
                                <Chip
                                  label={product.stock_available > 0 ? product.stock_available : 'Out'}
                                  size="small"
                                  color={product.stock_available > 0 ? 'success' : 'error'}
                                  variant="outlined"
                                />
                              </TableCell>
                              <TableCell align="center">
                                <IconButton size="small" color="primary" onClick={() => addProductToOrder(product)}>
                                  <Add />
                                </IconButton>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </>
              )}
            </Grid>

            {/* Right: Order Summary */}
            <Grid item xs={12} md={5}>
              <Paper sx={{ p: 2, position: 'sticky', top: 0 }}>
                <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                  Order Summary
                </Typography>

                {orderItems.length === 0 ? (
                  <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                    No items added yet
                  </Typography>
                ) : (
                  <>
                    <TableContainer sx={{ maxHeight: 300, mb: 2 }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Item</TableCell>
                            <TableCell>Qty</TableCell>
                            <TableCell>Price</TableCell>
                            <TableCell>Total</TableCell>
                            <TableCell></TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {orderItems.map((item, index) => (
                            <TableRow key={index}>
                              <TableCell>
                                <Typography variant="body2" noWrap sx={{ maxWidth: 100 }}>
                                  {item.product_name}
                                </Typography>
                                {item.is_custom && (
                                  <Chip label="Custom" size="small" color="warning" sx={{ mt: 0.5 }} />
                                )}
                              </TableCell>
                              <TableCell>
                                <TextField
                                  type="number"
                                  size="small"
                                  value={item.quantity}
                                  onChange={(e) => updateItemQuantity(index, parseInt(e.target.value) || 0)}
                                  sx={{ width: 55 }}
                                  inputProps={{ min: 1 }}
                                />
                              </TableCell>
                              <TableCell>
                                <TextField
                                  type="number"
                                  size="small"
                                  value={item.price}
                                  onChange={(e) => updateItemPrice(index, parseFloat(e.target.value) || 0)}
                                  sx={{ width: 65 }}
                                  inputProps={{ min: 0, step: 0.5 }}
                                />
                              </TableCell>
                              <TableCell>₹{(item.quantity * item.price).toFixed(0)}</TableCell>
                              <TableCell>
                                <IconButton size="small" color="error" onClick={() => removeItem(index)}>
                                  <Delete fontSize="small" />
                                </IconButton>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>

                    <Divider sx={{ my: 1 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                      <Typography variant="h6">Total:</Typography>
                      <Typography variant="h6" color="primary.main" fontWeight="bold">
                        ₹{orderTotal.toFixed(2)}
                      </Typography>
                    </Box>
                  </>
                )}

                <Divider sx={{ my: 1 }} />

                <FormControlLabel
                  control={
                    <Switch
                      checked={sendWhatsApp}
                      onChange={(e) => setSendWhatsApp(e.target.checked)}
                      color="success"
                    />
                  }
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <WhatsApp color="success" fontSize="small" />
                      <Typography variant="body2">Send WhatsApp to Seller</Typography>
                    </Box>
                  }
                />
              </Paper>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={closePlaceOrder}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <Send />}
            onClick={handleSubmitOrder}
            disabled={submitting || orderItems.length === 0 || !selectedRetailer || !selectedSeller}
          >
            {submitting ? 'Placing...' : 'Place Order'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Custom Item Dialog */}
      <Dialog open={customItemDialog} onClose={() => setCustomItemDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Custom Item (Not in Inventory)</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2, mt: 1 }}>
            This item will be marked as custom in the WhatsApp message sent to the seller.
          </Alert>
          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Product Name"
                value={customItem.product_name}
                onChange={(e) => setCustomItem({ ...customItem, product_name: e.target.value })}
                placeholder="e.g., Tata Salt 1kg"
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Quantity"
                value={customItem.quantity}
                onChange={(e) => setCustomItem({ ...customItem, quantity: parseInt(e.target.value) || 0 })}
                placeholder="e.g., 5"
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Price (₹)"
                value={customItem.price}
                onChange={(e) => setCustomItem({ ...customItem, price: parseFloat(e.target.value) || 0 })}
                placeholder="e.g., 25.50"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCustomItemDialog(false)}>Cancel</Button>
          <Button variant="contained" onClick={addCustomItemToOrder} color="warning">
            Add Item
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Order Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={closeEditOrder}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { height: '85vh' } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Edit color="primary" />
          Edit Order {editingOrder ? `#${editingOrder.id.slice(-8)}` : ''}
        </DialogTitle>
        <DialogContent dividers>
          {editingOrder && (
            <Grid container spacing={3}>
              {/* Order Status */}
              <Grid item xs={12}>
                <FormControl fullWidth size="small">
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={editStatus}
                    label="Status"
                    onChange={(e) => setEditStatus(e.target.value)}
                  >
                    <MenuItem value="pending">Pending</MenuItem>
                    <MenuItem value="processing">Processing</MenuItem>
                    <MenuItem value="shipped">Shipped</MenuItem>
                    <MenuItem value="delivered">Delivered</MenuItem>
                    <MenuItem value="cancelled">Cancelled</MenuItem>
                  </Select>
                </FormControl>
              </Grid>

              {/* Delivery Address */}
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  size="small"
                  label="Delivery Address"
                  value={editDeliveryAddress}
                  onChange={(e) => setEditDeliveryAddress(e.target.value)}
                  multiline
                  rows={2}
                />
              </Grid>

              {/* Notes */}
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  size="small"
                  label="Notes"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  multiline
                  rows={2}
                />
              </Grid>

              {/* Order Items */}
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="subtitle1" fontWeight="bold">
                    Order Items
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddCircleOutline />}
                    onClick={() => setEditCustomItemDialog(true)}
                    color="warning"
                  >
                    Add Item
                  </Button>
                </Box>

                {editItems.length === 0 ? (
                  <Alert severity="info">No items in this order</Alert>
                ) : (
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Product</TableCell>
                          <TableCell sx={{ width: 80 }}>Qty</TableCell>
                          <TableCell sx={{ width: 90 }}>Price (₹)</TableCell>
                          <TableCell sx={{ width: 80 }}>Total</TableCell>
                          <TableCell sx={{ width: 50 }}></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {editItems.map((item, index) => (
                          <TableRow key={index}>
                            <TableCell>
                              <Typography variant="body2">
                                {item.product_name}
                              </Typography>
                              {item.is_custom && (
                                <Chip label="Custom" size="small" color="warning" sx={{ mt: 0.5 }} />
                              )}
                            </TableCell>
                            <TableCell>
                              <TextField
                                type="number"
                                size="small"
                                value={item.quantity}
                                onChange={(e) => editUpdateItemQuantity(index, parseInt(e.target.value) || 0)}
                                sx={{ width: 65 }}
                                inputProps={{ min: 1 }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                type="number"
                                size="small"
                                value={item.price}
                                onChange={(e) => editUpdateItemPrice(index, parseFloat(e.target.value) || 0)}
                                sx={{ width: 75 }}
                                inputProps={{ min: 0, step: 0.5 }}
                              />
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2" fontWeight="medium">
                                ₹{(item.quantity * item.price).toFixed(0)}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <IconButton size="small" color="error" onClick={() => editRemoveItem(index)}>
                                <Delete fontSize="small" />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                  <Typography variant="h6">
                    Total: <strong>₹{editOrderTotal.toFixed(2)}</strong>
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={closeEditOrder}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleSaveEditOrder}
            disabled={editSubmitting || editItems.length === 0}
            startIcon={editSubmitting ? <CircularProgress size={18} color="inherit" /> : undefined}
          >
            {editSubmitting ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Order - Add Custom Item Dialog */}
      <Dialog open={editCustomItemDialog} onClose={() => setEditCustomItemDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Item to Order</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Product Name"
                value={editCustomItem.product_name}
                onChange={(e) => setEditCustomItem({ ...editCustomItem, product_name: e.target.value })}
                placeholder="e.g., Tata Salt 1kg"
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Quantity"
                type="number"
                value={editCustomItem.quantity}
                onChange={(e) => setEditCustomItem({ ...editCustomItem, quantity: parseInt(e.target.value) || 0 })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Price (₹)"
                type="number"
                value={editCustomItem.price}
                onChange={(e) => setEditCustomItem({ ...editCustomItem, price: parseFloat(e.target.value) || 0 })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditCustomItemDialog(false)}>Cancel</Button>
          <Button variant="contained" onClick={addEditCustomItem} color="primary">
            Add Item
          </Button>
        </DialogActions>
      </Dialog>

      {/* Assign Delivery Partner Dialog */}
      <Dialog
        open={assignDialogOpen}
        onClose={closeAssignDelivery}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LocalShipping color="info" />
          Assign Delivery Partner
        </DialogTitle>
        <DialogContent>
          {assigningOrder && (
            <Box sx={{ mt: 1 }}>
              <Alert severity="info" sx={{ mb: 2 }}>
                Order #{assigningOrder.id.slice(-8)} - ₹{assigningOrder.total_amount?.toLocaleString() || '0'}
              </Alert>

              <Typography variant="subtitle2" gutterBottom>
                Select a Delivery Partner
              </Typography>

              {loadingPartners ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                  <CircularProgress />
                </Box>
              ) : deliveryPartners.length === 0 ? (
                <Alert severity="warning">No delivery partners found. Add partners in Delivery Partners section.</Alert>
              ) : (
                <Autocomplete
                  options={deliveryPartners}
                  getOptionLabel={(partner: any) => {
                    const name = partner.full_name || partner.name || '';
                    const phone = partner.phone_number || '';
                    const status = partner.is_online ? '🟢' : '🔴';
                    const vehicle = partner.vehicle_type ? ` (${partner.vehicle_type})` : '';
                    return `${status} ${name}${vehicle} - ${phone}`;
                  }}
                  value={selectedPartner}
                  onChange={(_, value) => setSelectedPartner(value)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Search delivery partner..."
                      placeholder="By name or phone number"
                      size="small"
                    />
                  )}
                  renderOption={(props, partner: any) => (
                    <Box component="li" {...props} key={partner.id}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
                        <Avatar sx={{ width: 32, height: 32, bgcolor: partner.is_online ? 'success.main' : 'grey.400' }}>
                          {(partner.full_name || partner.name || 'D')[0].toUpperCase()}
                        </Avatar>
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="body2" fontWeight="medium">
                            {partner.full_name || partner.name || 'Unknown'}
                            {partner.vehicle_type && (
                              <Chip label={partner.vehicle_type} size="small" sx={{ ml: 1 }} />
                            )}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {partner.phone_number || 'No phone'} {partner.is_online ? '• Online' : '• Offline'}
                            {partner.total_deliveries ? ` • ${partner.total_deliveries} deliveries` : ''}
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  )}
                  isOptionEqualToValue={(option, value) => option.id === value.id}
                />
              )}

              {selectedPartner && (
                <Paper sx={{ p: 2, mt: 2 }} variant="outlined">
                  <Typography variant="subtitle2" gutterBottom>Selected Partner</Typography>
                  <Stack spacing={0.5}>
                    <Typography variant="body2">
                      <strong>Name:</strong> {selectedPartner.full_name || selectedPartner.name}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Phone:</strong> {selectedPartner.phone_number}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Vehicle:</strong> {selectedPartner.vehicle_type || 'N/A'}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Status:</strong>{' '}
                      <Chip
                        label={selectedPartner.is_online ? 'Online' : 'Offline'}
                        size="small"
                        color={selectedPartner.is_online ? 'success' : 'default'}
                      />
                    </Typography>
                  </Stack>
                  <Alert severity="info" sx={{ mt: 2 }}>
                    A WhatsApp message with order details will be sent to this delivery partner.
                  </Alert>
                </Paper>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={closeAssignDelivery}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAssignDelivery}
            disabled={assigningPartner || !selectedPartner}
            startIcon={assigningPartner ? <CircularProgress size={18} color="inherit" /> : <LocalShipping />}
            color="info"
          >
            {assigningPartner ? 'Assigning...' : 'Assign & Notify'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
