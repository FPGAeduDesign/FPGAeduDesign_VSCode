library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

-- FSM de demostracion. El estado es interno para permitir su extraccion.
entity controller is
    generic (TICK_CYCLES : positive := 6750000);
    port (clk : in std_logic; reset : in std_logic; led : out std_logic);
end entity;

architecture rtl of controller is
    type state_t is (IDLE, ACTIVE, PAUSE);
    signal state : state_t;
    signal next_state : state_t;
    signal count : natural range 0 to TICK_CYCLES - 1 := 0;
    signal state_view : std_logic_vector(1 downto 0);
begin
    process(clk)
    begin
        if rising_edge(clk) then
            if reset = '1' then
                count <= 0;
                state <= IDLE;
            elsif count = TICK_CYCLES - 1 then
                count <= 0;
                state <= next_state;
            else
                count <= count + 1;
            end if;
        end if;
    end process;

    process(all)
    begin
        next_state <= state;
        case state is
            when IDLE => next_state <= ACTIVE;
            when ACTIVE => next_state <= PAUSE;
            when PAUSE => next_state <= IDLE;
        end case;
    end process;
    led <= '1' when state = ACTIVE else '0';
    state_view <= "00" when state = IDLE else "01" when state = ACTIVE else "10";
end architecture;
