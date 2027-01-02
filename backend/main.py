from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Float
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from typing import Optional

# --- Database Setup ---
DATABASE_URL = "sqlite:///./macrobite.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, nullable=False)
    password = Column(String, nullable=False)

class Meal(Base):
    __tablename__ = "meals"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)  # High Protein, Low Calorie, Bulking, Vegan, Keto
    description = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    calories = Column(Integer, nullable=False)
    protein = Column(Integer, nullable=False)
    carbs = Column(Integer, nullable=False)
    fats = Column(Integer, nullable=False)
    image_emoji = Column(String, default="🥗")
    is_available = Column(Integer, default=1)  # 1 = In Stock, 0 = Sold Out

class Order(Base):
    __tablename__ = "orders"
    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String, index=True, nullable=False)
    items_summary = Column(String, nullable=False)
    total_price = Column(Float, nullable=False)
    total_calories = Column(Integer, nullable=False)
    total_protein = Column(Integer, nullable=False)
    address = Column(String, nullable=False)
    status = Column(String, default="Order Placed")

Base.metadata.create_all(bind=engine)

# --- Seed Default Healthy Meals ---
def seed_meals():
    db = SessionLocal()
    if db.query(Meal).count() == 0:
        default_meals = [
            Meal(name="Grilled Chicken Quinoa Bowl", category="High Protein", description="Herb-marinated chicken breast, fluffy quinoa, roasted broccoli & light tahini drizzle.", price=299, calories=480, protein=42, carbs=38, fats=14, image_emoji="🍗", is_available=1),
            Meal(name="Egg White & Avocado Wrap", category="Low Calorie", description="Whole-wheat wrap with fluffy egg whites, smashed avocado, spinach & salsa.", price=199, calories=320, protein=24, carbs=28, fats=12, image_emoji="🌯", is_available=1),
            Meal(name="Peanut Butter Protein Oats", category="Bulking", description="Rolled oats cooked with whey protein, banana slices, chia seeds & crunchy peanut butter.", price=229, calories=560, protein=32, carbs=64, fats=18, image_emoji="🥣", is_available=1),
            Meal(name="Tandoori Paneer Power Salad", category="High Protein", description="Smoky grilled paneer cubes, crisp greens, cherry tomatoes, cucumber & mint yogurt dressing.", price=269, calories=410, protein=28, carbs=18, fats=22, image_emoji="🥗", is_available=1),
            Meal(name="Tofu & Chickpea Buddha Bowl", category="Vegan", description="Crispy baked tofu, spiced chickpeas, sweet potato, kale & lemon-garlic dressing.", price=249, calories=430, protein=22, carbs=46, fats=15, image_emoji="🥦", is_available=1),
            Meal(name="Keto Chicken & Zoodle Bowl", category="Keto", description="Garlic butter chicken strips over zucchini noodles with olives and parmesan.", price=319, calories=390, protein=36, carbs=8, fats=24, image_emoji="🥑", is_available=1),
            Meal(name="Double Chicken Brown Rice Box", category="Bulking", description="Extra portion of grilled chicken, steamed brown rice, green beans & pepper sauce.", price=349, calories=640, protein=54, carbs=62, fats=16, image_emoji="🍱", is_available=1),
            Meal(name="Greek Yogurt Berry Parfait", category="Low Calorie", description="High-protein unsweetened Greek yogurt layered with mixed berries and almonds.", price=179, calories=240, protein=18, carbs=22, fats=8, image_emoji="🫐", is_available=1),
        ]
        db.add_all(default_meals)
        db.commit()
    db.close()

seed_meals()

# --- FastAPI App ---
app = FastAPI(title="MacroBite API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# --- Schemas ---
class RegisterRequest(BaseModel):
    name: str
    email: str
    phone: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str

class MealCreate(BaseModel):
    name: str
    category: str
    description: str
    price: float
    calories: int
    protein: int
    carbs: int
    fats: int
    image_emoji: Optional[str] = "🥗"
    is_available: Optional[int] = 1

class MealUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    calories: Optional[int] = None
    protein: Optional[int] = None
    carbs: Optional[int] = None
    fats: Optional[int] = None
    image_emoji: Optional[str] = None
    is_available: Optional[int] = None

class OrderCreate(BaseModel):
    user_email: str
    items_summary: str
    total_price: float
    total_calories: int
    total_protein: int
    address: str

class StatusUpdate(BaseModel):
    status: str

# --- Routes ---
@app.get("/")
def root():
    return {"message": "MacroBite Healthy Food Delivery API is running"}

@app.post("/register")
def register(user: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == user.email).first():
        raise HTTPException(status_code=400, detail="Email already registered.")
    new_user = User(name=user.name, email=user.email, phone=user.phone, password=user.password)
    db.add(new_user)
    db.commit()
    return {"message": "Account created successfully"}

@app.post("/login")
def login(creds: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == creds.email, User.password == creds.password).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {"name": user.name, "email": user.email, "phone": user.phone}

@app.get("/meals")
def get_meals(category: Optional[str] = None, db: Session = Depends(get_db)):
    if category and category != "All":
        return db.query(Meal).filter(Meal.category == category).all()
    return db.query(Meal).all()

@app.post("/admin/meals")
def add_meal(meal: MealCreate, db: Session = Depends(get_db)):
    new_meal = Meal(**meal.model_dump())
    db.add(new_meal)
    db.commit()
    db.refresh(new_meal)
    return new_meal

@app.patch("/admin/meals/{meal_id}")
def update_meal(meal_id: int, updates: MealUpdate, db: Session = Depends(get_db)):
    meal = db.query(Meal).filter(Meal.id == meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Meal not found.")
    for key, value in updates.model_dump(exclude_unset=True).items():
        setattr(meal, key, value)
    db.commit()
    db.refresh(meal)
    return meal

@app.delete("/admin/meals/{meal_id}")
def delete_meal(meal_id: int, db: Session = Depends(get_db)):
    meal = db.query(Meal).filter(Meal.id == meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Meal not found.")
    db.delete(meal)
    db.commit()
    return {"message": "Meal deleted"}

@app.post("/orders")
def create_order(order: OrderCreate, db: Session = Depends(get_db)):
    new_order = Order(**order.model_dump(), status="Order Placed")
    db.add(new_order)
    db.commit()
    db.refresh(new_order)
    return new_order

@app.get("/orders/{user_email}")
def get_user_orders(user_email: str, db: Session = Depends(get_db)):
    return db.query(Order).filter(Order.user_email == user_email).order_by(Order.id.desc()).all()

@app.get("/admin/orders")
def get_all_orders(db: Session = Depends(get_db)):
    return db.query(Order).order_by(Order.id.desc()).all()

@app.get("/admin/stats")
def get_admin_stats(db: Session = Depends(get_db)):
    orders = db.query(Order).all()
    meals_count = db.query(Meal).count()
    revenue = sum(o.total_price for o in orders if o.status != "Cancelled")
    active_orders = sum(1 for o in orders if o.status in ["Order Placed", "Preparing", "Out for Delivery"])
    return {
        "total_revenue": revenue,
        "total_orders": len(orders),
        "active_orders": active_orders,
        "total_meals": meals_count,
    }

@app.patch("/orders/{order_id}/status")
def update_order_status(order_id: int, update: StatusUpdate, db: Session = Depends(get_db)):
    allowed = ["Order Placed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"]
    if update.status not in allowed:
        raise HTTPException(status_code=400, detail="Invalid status.")
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    order.status = update.status
    db.commit()
    return {"message": f"Status updated to {update.status}"}