package services

import (
	"errors"
	"regexp"
	"strings"

	"github.com/fidelia/pos-backend/internal/models"
	"github.com/fidelia/pos-backend/internal/repository"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CustomerService interface {
	GetAllCustomers(search string) ([]models.Customer, error)
	GetCustomerByID(id uuid.UUID) (*models.Customer, error)
	CreateCustomer(customer *models.Customer) (*models.Customer, error)
	UpdateCustomer(id uuid.UUID, input CustomerUpdateInput) (*models.Customer, error)
	DeleteCustomer(id uuid.UUID) error
	TopUpDeposit(customerID uuid.UUID, amount float64) (*models.Customer, error)

	// Membership Tiers
	GetAllTiers() ([]models.MembershipTier, error)
	GetTierByID(id uuid.UUID) (*models.MembershipTier, error)
	CreateTier(tier *models.MembershipTier) (*models.MembershipTier, error)
	UpdateTier(tier *models.MembershipTier) (*models.MembershipTier, error)
	UpdateTierDiscount(id uuid.UUID, percent float64) (*models.MembershipTier, error)
	DeleteTier(id uuid.UUID) error
}

// CustomerUpdateInput carries only the fields a cashier/manager may edit. Deposit balance,
// lifetime spend and loyalty points are deliberately absent: they are owned by the payment
// and checkout flows, never by a profile edit.
type CustomerUpdateInput struct {
	Name             *string    `json:"name"`
	Phone            *string    `json:"phone"`
	Email            *string    `json:"email"`
	MembershipTierID *uuid.UUID `json:"membership_tier_id"`
	Notes            *string    `json:"notes"`
}

// fields builds the allow-listed column map, skipping anything the client did not send.
func (in CustomerUpdateInput) fields() map[string]interface{} {
	fields := make(map[string]interface{}, 5)
	if in.Name != nil {
		fields["name"] = *in.Name
	}
	if in.Phone != nil {
		fields["phone"] = *in.Phone
	}
	if in.Email != nil {
		fields["email"] = *in.Email
	}
	if in.MembershipTierID != nil {
		fields["membership_tier_id"] = *in.MembershipTierID
	}
	if in.Notes != nil {
		fields["notes"] = *in.Notes
	}
	return fields
}

type customerService struct {
	custRepo repository.CustomerRepository
}

func NewCustomerService(custRepo repository.CustomerRepository) CustomerService {
	return &customerService{custRepo: custRepo}
}

func (s *customerService) GetAllCustomers(search string) ([]models.Customer, error) {
	return s.custRepo.FindAllCustomers(search)
}

func (s *customerService) GetCustomerByID(id uuid.UUID) (*models.Customer, error) {
	return s.custRepo.FindCustomerByID(id)
}

var memberPhonePattern = regexp.MustCompile(`^628[0-9]{8,12}$`)

func normalizeMemberPhone(phone string) (string, error) {
	phone = strings.NewReplacer(" ", "", "\t", "", "\n", "", "\r", "", "-", "", "(", "", ")", "").Replace(phone)
	if phone == "" {
		return "", errors.New("nomor HP member wajib diisi")
	}
	if strings.HasPrefix(phone, "08") {
		phone = "62" + phone[1:]
	} else {
		phone = strings.TrimPrefix(phone, "+")
	}
	if !memberPhonePattern.MatchString(phone) {
		return "", errors.New("masukkan nomor HP yang diawali 08, 628, atau +628")
	}
	return phone, nil
}

func (s *customerService) checkCustomerPhone(phone string, member bool, customerID uuid.UUID) error {
	if phone == "" {
		return nil
	}
	candidates := []string{phone}
	if member {
		candidates = append(candidates, "0"+phone[2:], "+"+phone)
	}
	for _, candidate := range candidates {
		existing, err := s.custRepo.FindCustomerByPhone(candidate)
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if existing != nil && existing.ID != customerID {
			return errors.New("nomor HP sudah digunakan pelanggan lain")
		}
	}
	return nil
}

func (s *customerService) CreateCustomer(customer *models.Customer) (*models.Customer, error) {
	member := customer.MembershipTierID != nil
	if member {
		phone, err := normalizeMemberPhone(customer.Phone)
		if err != nil {
			return nil, err
		}
		customer.Phone = phone
	}
	if err := s.checkCustomerPhone(customer.Phone, member, uuid.Nil); err != nil {
		return nil, err
	}
	if err := s.custRepo.CreateCustomer(customer); err != nil {
		return nil, err
	}
	return s.custRepo.FindCustomerByID(customer.ID)
}

func (s *customerService) UpdateCustomer(id uuid.UUID, input CustomerUpdateInput) (*models.Customer, error) {
	if input.Phone != nil || input.MembershipTierID != nil {
		customer, err := s.custRepo.FindCustomerByID(id)
		if err != nil {
			return nil, err
		}
		member := input.MembershipTierID != nil || customer.MembershipTierID != nil
		phone := customer.Phone
		if input.Phone != nil {
			phone = strings.TrimSpace(*input.Phone)
		}
		if member {
			phone, err = normalizeMemberPhone(phone)
			if err != nil {
				return nil, err
			}
		}
		if err := s.checkCustomerPhone(phone, member, id); err != nil {
			return nil, err
		}
		input.Phone = &phone
	}
	if input.Name != nil && strings.TrimSpace(*input.Name) == "" {
		return nil, errors.New("customer name cannot be empty")
	}

	if err := s.custRepo.UpdateCustomerFields(id, input.fields()); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("customer not found")
		}
		return nil, err
	}
	return s.custRepo.FindCustomerByID(id)
}

func (s *customerService) DeleteCustomer(id uuid.UUID) error {
	return s.custRepo.DeleteCustomer(id)
}

func (s *customerService) TopUpDeposit(customerID uuid.UUID, amount float64) (*models.Customer, error) {
	if amount <= 0 {
		return nil, errors.New("top-up deposit amount must be greater than zero")
	}
	// A single atomic increment: the balance is computed by the database, so two concurrent
	// top-ups add up instead of overwriting each other.
	if err := s.custRepo.IncrementDeposit(nil, customerID, amount); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("customer not found")
		}
		return nil, err
	}

	return s.custRepo.FindCustomerByID(customerID)
}

func (s *customerService) GetAllTiers() ([]models.MembershipTier, error) {
	return s.custRepo.FindAllTiers()
}

func (s *customerService) GetTierByID(id uuid.UUID) (*models.MembershipTier, error) {
	return s.custRepo.FindTierByID(id)
}

func (s *customerService) CreateTier(tier *models.MembershipTier) (*models.MembershipTier, error) {
	if err := s.custRepo.CreateTier(tier); err != nil {
		return nil, err
	}
	return tier, nil
}

func (s *customerService) UpdateTier(tier *models.MembershipTier) (*models.MembershipTier, error) {
	if err := s.custRepo.UpdateTier(tier); err != nil {
		return nil, err
	}
	return tier, nil
}

func (s *customerService) UpdateTierDiscount(id uuid.UUID, percent float64) (*models.MembershipTier, error) {
	return s.custRepo.UpdateTierDiscount(id, percent)
}

func (s *customerService) DeleteTier(id uuid.UUID) error {
	return s.custRepo.DeleteTier(id)
}
