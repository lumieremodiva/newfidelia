import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { appointmentService } from '../../services/appointmentService';
import { serviceService } from '../../services/serviceService';
import { rbacService } from '../../services/rbacService';
import { customerService } from '../../services/customerService';
import { useCart } from '../../hooks/useCart';
import {
  Appointment,
  AppointmentStatus,
  Employee,
  Service,
  Customer,
} from '../../types';
import {
  Calendar,
  Plus,
  Clock,
  User,
  CheckCircle,
  AlertCircle,
  Scissors,
  ArrowRight,
  Sparkles,
  Phone
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import SearchableInfiniteSelect from '../../components/ui/SearchableInfiniteSelect';
import Badge from '../../components/ui/Badge';
import { DateRangePicker, DateRange } from '../../components/ui/DateRangePicker';
import { useToast } from '../../hooks/useToast';

export const AppointmentsPage: React.FC = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const { addItem, setCustomer } = useCart();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [selectedStylistId, setSelectedStylistId] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // New Appointment Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [custId, setCustId] = useState<string>('');
  const [stylistId, setStylistId] = useState<string>('');
  const [serviceId, setServiceId] = useState<string>('');
  const [appTime, setAppTime] = useState<string>('10:00');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Confirmation Modals State
  const [isSaveBookingConfirmOpen, setIsSaveBookingConfirmOpen] = useState<boolean>(false);
  const [isCancelBookingConfirmOpen, setIsCancelBookingConfirmOpen] = useState<boolean>(false);
  const [cancellingAppId, setCancellingAppId] = useState<string | null>(null);

  const loadAppointmentData = async () => {
    try {
      const [appList, empList, srvList, custList] = await Promise.all([
        appointmentService.getAppointments(),
        rbacService.getEmployees(),
        serviceService.getServices(),
        customerService.getCustomers(),
      ]);
      setAppointments(appList);
      setEmployees(empList);
      setServices(srvList);
      setCustomers(custList);
      if (empList.length > 0 && !stylistId) {
        setStylistId(empList[0].id);
      }
      if (srvList.length > 0 && !serviceId) {
        setServiceId(srvList[0].id);
      }
      if (custList.length > 0 && !custId) {
        setCustId(custList[0].id);
      }
    } catch (err: any) {
      toast.error('Gagal Memuat Jadwal', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAppointmentData();
  }, []);

  const stylistFilterOptions = React.useMemo(() => {
    const allOpt = {
      value: 'ALL',
      label: 'Semua Stylist Salon',
      badge: `${employees.length} Stylist`,
      avatarText: 'ALL',
    };
    const empOpts = employees.map((e) => ({
      value: e.id,
      label: e.name,
      subLabel: e.job_title || 'Stylist',
      badge: e.job_title,
      avatarText: e.name.slice(0, 2).toUpperCase(),
    }));
    return [allOpt, ...empOpts];
  }, [employees]);

  const customerOptions = React.useMemo(() => {
    return customers.map((c) => ({
      value: c.id,
      label: c.name,
      subLabel: `Telp: ${c.phone || '-'} • Tier: ${c.membership_tier?.name || 'General'}`,
      badge: c.membership_tier?.name || 'General',
      avatarText: c.name.slice(0, 2).toUpperCase(),
    }));
  }, [customers]);

  const stylistOptions = React.useMemo(() => {
    return employees.map((e) => ({
      value: e.id,
      label: e.name,
      subLabel: e.job_title || 'Stylist',
      badge: e.job_title,
      avatarText: e.name.slice(0, 2).toUpperCase(),
    }));
  }, [employees]);

  const serviceOptions = React.useMemo(() => {
    return services.map((s) => ({
      value: s.id,
      label: s.name,
      subLabel: `${s.duration_minutes} Menit • Rp ${s.price.toLocaleString('id-ID')}`,
      badge: `${s.duration_minutes}m`,
      avatarText: 'SC',
    }));
  }, [services]);

  const handleFormSubmitAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaveBookingConfirmOpen(true);
  };

  const executeCreateAppointment = async () => {
    const srv = services.find((s) => s.id === serviceId);
    const duration = srv?.duration_minutes || 60;

    const startDateTime = new Date(`${selectedDate}T${appTime}:00+07:00`);
    const endDateTime = new Date(startDateTime.getTime() + duration * 60000);

    setIsSubmitting(true);
    try {
      await appointmentService.createAppointment({
        customer_id: custId,
        stylist_id: stylistId,
        service_id: serviceId,
        start_time: startDateTime.toISOString(),
        end_time: endDateTime.toISOString(),
        status: 'CONFIRMED',
        notes: notes,
      });

      toast.success('Janji Temu Dibuat!', 'Jadwal booking telah berhasil disimpan tanpa bentrok.');
      setIsSaveBookingConfirmOpen(false);
      setIsModalOpen(false);
      setNotes('');
      loadAppointmentData();
    } catch (err: any) {
      toast.error('Gagal Membuat Jadwal', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePromptCancel = (appId: string) => {
    setCancellingAppId(appId);
    setIsCancelBookingConfirmOpen(true);
  };

  const executeCancelBooking = async () => {
    if (!cancellingAppId) return;
    try {
      await appointmentService.updateStatus(cancellingAppId, 'CANCELLED');
      toast.success('Booking Dibatalkan', 'Status janji temu telah diubah menjadi dibatalkan.');
      setIsCancelBookingConfirmOpen(false);
      setCancellingAppId(null);
      loadAppointmentData();
    } catch (err: any) {
      toast.error('Gagal Membatalkan Booking', err.message);
    }
  };

  const handleUpdateStatus = async (appId: string, newStatus: AppointmentStatus) => {
    try {
      await appointmentService.updateStatus(appId, newStatus);
      toast.success('Status Diperbarui', `Status booking diubah ke ${newStatus}.`);
      loadAppointmentData();
    } catch (err: any) {
      toast.error('Gagal Mengubah Status', err.message);
    }
  };

  const handleSendToPOS = (app: Appointment) => {
    const cust = customers.find((c) => c.id === app.customer_id) || null;
    const srv = services.find((s) => s.id === app.service_id);
    const stylist = employees.find((e) => e.id === app.stylist_id);

    if (srv) {
      setCustomer(cust);
      addItem(srv, 'SERVICE', stylist?.id, stylist?.name);
      toast.success('Kirim ke Kasir', `${srv.name} dimasukkan ke keranjang kasir.`);
      navigate('/pos');
    }
  };

  const filteredAppointments = appointments.filter((app) => {
    const matchesStylist = selectedStylistId === 'ALL' || app.stylist_id === selectedStylistId;
    return matchesStylist;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Visual Booking Calendar & Penjadwalan
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Jadwal Janji Temu per Stylist • Deteksi Bentrok Jadwal (Anti Double-Booking) • Kirim Langsung ke Kasir
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setIsModalOpen(true)}
          className="shadow-sm font-bold text-xs"
        >
          Buat Booking Baru
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full sm:w-80">
          <label className="text-xs font-bold text-slate-700 whitespace-nowrap">Filter Stylist:</label>
          <div className="flex-1">
            <SearchableInfiniteSelect
              placeholder="Semua Stylist Salon"
              searchPlaceholder="Cari nama stylist..."
              options={stylistFilterOptions}
              value={selectedStylistId}
              onChange={(val) => setSelectedStylistId(val || 'ALL')}
              multiple={false}
              clearable={false}
              size="sm"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <DateRangePicker
            value={{ startDate: selectedDate, endDate: selectedDate }}
            onChange={(r) => setSelectedDate(r.startDate)}
            align="right"
            placeholder="Pilih Tanggal Jadwal"
          />
        </div>
      </div>

      {/* Visual Timeline Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAppointments.length === 0 ? (
          <div className="col-span-full h-64 bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center text-slate-400">
            <Calendar className="w-12 h-12 mb-2 stroke-1" />
            <p className="text-xs font-medium">Tidak ada booking untuk tanggal/stylist yang dipilih.</p>
          </div>
        ) : (
          filteredAppointments.map((app) => (
            <div
              key={app.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between space-y-3 hover:border-brand-500 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Clock className="w-4 h-4 text-brand-600" />
                    <span>
                      {new Date(app.start_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} -{' '}
                      {new Date(app.end_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <Badge
                    variant={
                      app.status === 'COMPLETED'
                        ? 'success'
                        : app.status === 'IN_PROGRESS'
                        ? 'brand'
                        : app.status === 'CONFIRMED'
                        ? 'purple'
                        : 'warning'
                    }
                    size="sm"
                  >
                    {app.status}
                  </Badge>
                </div>

                <h4 className="font-bold text-sm text-slate-900">{app.service_name}</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Stylist: <span className="font-semibold text-slate-800">{app.stylist_name}</span>
                </p>

                <div className="mt-3 p-2.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{app.customer_name}</span>
                    <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" /> {app.customer_phone}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-slate-800">
                    Rp {(app.service_price || 0).toLocaleString('id-ID')}
                  </span>
                </div>

                {app.notes && (
                  <p className="text-[11px] text-slate-500 italic mt-2">
                    Catatan: {app.notes}
                  </p>
                )}
              </div>

              {/* Status Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                {app.status === 'CONFIRMED' && (
                  <div className="flex items-center gap-2 w-full">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePromptCancel(app.id)}
                      className="text-xs text-rose-600 hover:bg-rose-50 border-rose-200"
                    >
                      Batalkan
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleUpdateStatus(app.id, 'IN_PROGRESS')}
                      className="flex-1 text-xs"
                    >
                      Mulai Kerjakan
                    </Button>
                  </div>
                )}

                {app.status === 'IN_PROGRESS' && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleUpdateStatus(app.id, 'COMPLETED')}
                    className="w-full text-xs"
                  >
                    Tandai Selesai
                  </Button>
                )}

                {app.status === 'COMPLETED' && (
                  <Button
                    size="sm"
                    variant="success"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    onClick={() => handleSendToPOS(app)}
                    className="w-full text-xs font-bold"
                  >
                    Kirim ke Kasir & Bayar
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Appointment Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Buat Janji Temu Pelanggan"
        description="Pilih pelanggan, stylist yang bertugas, layanan, dan jam reservasi."
        size="md"
        overflowVisible={true}
      >
        <form onSubmit={handleFormSubmitAppointment} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Pilih Pelanggan / Member *</label>
            <SearchableInfiniteSelect
              placeholder="Pilih Pelanggan"
              searchPlaceholder="Cari pelanggan berdasarkan nama, telepon, atau tier..."
              options={customerOptions}
              value={custId}
              onChange={(val) => setCustId(val || '')}
              multiple={false}
              clearable={false}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Stylist Bertugas *</label>
              <SearchableInfiniteSelect
                placeholder="Pilih Stylist"
                searchPlaceholder="Cari nama stylist..."
                options={stylistOptions}
                value={stylistId}
                onChange={(val) => setStylistId(val || '')}
                multiple={false}
                clearable={false}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Layanan Salon *</label>
              <SearchableInfiniteSelect
                placeholder="Pilih Layanan"
                searchPlaceholder="Cari nama layanan..."
                options={serviceOptions}
                value={serviceId}
                onChange={(val) => setServiceId(val || '')}
                multiple={false}
                clearable={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label className="block font-bold text-slate-700 text-xs">Tanggal Booking *</label>
              <DateRangePicker
                value={{ startDate: selectedDate, endDate: selectedDate }}
                onChange={(r) => setSelectedDate(r.startDate)}
                align="left"
                placeholder="Pilih Tanggal"
              />
            </div>
            <Input
              label="Jam Mulai Reservasi *"
              type="time"
              value={appTime}
              onChange={(e) => setAppTime(e.target.value)}
              required
            />
          </div>

          <Input
            label="Catatan Khusus / Preferensi"
            placeholder="Contoh: Konsultasi warna rambut, permintaan bilas air hangat..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Konfirmasi Booking
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Afirmasi Simpan Booking */}
      <ConfirmModal
        isOpen={isSaveBookingConfirmOpen}
        onClose={() => setIsSaveBookingConfirmOpen(false)}
        onConfirm={executeCreateAppointment}
        title="Konfirmasi Jadwal Janji Temu"
        message={`Apakah Anda yakin ingin menjadwalkan janji temu pada tanggal ${selectedDate} pukul ${appTime}?`}
        confirmText="Ya, Simpan Jadwal"
        isLoading={isSubmitting}
      />

      {/* Modal Afirmasi Batalkan Booking */}
      <ConfirmModal
        isOpen={isCancelBookingConfirmOpen}
        onClose={() => {
          setIsCancelBookingConfirmOpen(false);
          setCancellingAppId(null);
        }}
        onConfirm={executeCancelBooking}
        title="Konfirmasi Pembatalan Booking"
        message="Apakah Anda yakin ingin membatalkan jadwal janji temu ini? Status akan dialihkan ke CANCELLED."
        confirmText="Ya, Batalkan Booking"
        variant="danger"
      />
    </div>
  );
};

export default AppointmentsPage;
